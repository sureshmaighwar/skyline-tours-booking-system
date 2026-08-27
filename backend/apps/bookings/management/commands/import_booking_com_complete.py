# Deprecated: wrong imports and model fields. Use import_booking_com_excel or import_booking_com_xls instead.
# apps/bookings/management/commands/import_booking_com_complete.py
import pandas as pd
from django.core.management.base import BaseCommand
from django.db import transaction
from apps.accounts.models import User, UserType
from apps.rooms.models import Room
from apps.bookings.models import Reservation
from apps.payments.models import TransactionLog, TransactionType, TransactionSource
from apps.rooms.models import Platform
import re

class Command(BaseCommand):
    help = 'Import ALL Booking.com reservations from Excel files'
    
    def add_arguments(self, parser):
        parser.add_argument('excel_file_1', type=str, help='Path to first Excel file')
        parser.add_argument('excel_file_2', type=str, nargs='?', help='Path to second Excel file')
    
    @transaction.atomic
    def handle(self, *args, **options):
        self.stdout.write(self.style.SUCCESS('Starting Booking.com import...'))
        
        # Read Excel files
        try:
            df1 = pd.read_excel(options['excel_file_1'])
            self.stdout.write(f'✅ Read {len(df1)} rows from first file')
        except Exception as e:
            self.stdout.write(self.style.ERROR(f'Error reading first file: {str(e)}'))
            return
        
        df = df1
        if options.get('excel_file_2'):
            try:
                df2 = pd.read_excel(options['excel_file_2'])
                df = pd.concat([df1, df2], ignore_index=True)
                self.stdout.write(f'✅ Read {len(df2)} rows from second file')
            except Exception as e:
                self.stdout.write(self.style.WARNING(f'Error reading second file: {str(e)}'))
        
        # Get lookup objects
        customer_type, _ = UserType.objects.get_or_create(id=4, defaults={'type': 'Customer'})
        booking_com, _ = Platform.objects.get_or_create(name='Booking.com', defaults={'commission_rate': 0.15})
        payment_type, _ = TransactionType.objects.get_or_create(type='Payment')
        booking_source, _ = TransactionSource.objects.get_or_create(source='Booking.com')
        
        # Room mapping
        room_mapping = {
            'Single Room with Private Bathroom': '101',
            'Double Room with Private Bathroom': '102',
            'Twin Room with Bathroom': '201',
            'Suite': '301',
            'Apartment': '401',
            'Luxury Apartment 415': '415',
            'Deluxe Apartment 504': '504',
        }
        
        imported_count = 0
        skipped_count = 0
        
        for index, row in df.iterrows():
            try:
                # Extract data
                book_number = str(row.get('Book number', ''))
                guest_name = str(row.get('Guest name(s)', '')).strip()
                
                if not book_number or book_number == 'nan':
                    skipped_count += 1
                    continue
                
                # Create email
                email = f"{guest_name.lower().replace(' ', '.').replace(',', '')}.{book_number}@booking.com"
                email = re.sub(r'[^a-z0-9.@]', '', email)[:254]
                
                # Create user
                user, _ = User.objects.get_or_create(
                    email=email,
                    defaults={
                        'firstname': guest_name.split()[0] if guest_name else 'Guest',
                        'lastname': guest_name.split()[-1] if guest_name else 'User',
                        'user_type': customer_type,
                        'auth_provider': 'booking_com',
                        'is_verified': True,
                    }
                )
                
                # Get room
                unit_type = str(row.get('Unit type', ''))
                room_number = room_mapping.get(unit_type, '102')
                room = Room.objects.get(room_number=room_number)
                
                # Parse price
                price_str = str(row.get('Price', '0')).replace(' USD', '').replace(',', '')
                total_payment = float(price_str) if price_str else 0.0
                
                # Check if canceled
                status = str(row.get('Status', 'ok')).lower()
                is_canceled = 'cancel' in status or 'fraudulent' in status
                
                # Create reservation
                reservation = Reservation.objects.create(
                    user=user,
                    room=room,
                    platform=booking_com,
                    check_in_date=pd.to_datetime(row['Check-in']).date(),
                    check_out_date=pd.to_datetime(row['Check-out']).date(),
                    total_payment=total_payment,
                    actually_paid=total_payment if not is_canceled else 0,
                    confirmed=not is_canceled,
                    ota_source='booking_com',
                    ota_reservation_id=book_number,
                )
                
                # Create transaction if not canceled
                if not is_canceled:
                    TransactionLog.objects.create(
                        reservation=reservation,
                        transaction_type=payment_type,
                        transaction_source=booking_source,
                        amount=total_payment,
                        transaction_status='completed',
                    )
                
                imported_count += 1
                
            except Exception as e:
                self.stdout.write(self.style.ERROR(f'Row {index}: {str(e)}'))
                skipped_count += 1
                continue
        
        # Summary
        self.stdout.write(self.style.SUCCESS('\n' + '='*50))
        self.stdout.write(self.style.SUCCESS(f'✅ Imported: {imported_count} reservations'))
        self.stdout.write(self.style.WARNING(f'⚠️  Skipped: {skipped_count} rows'))
        self.stdout.write(self.style.SUCCESS('='*50))