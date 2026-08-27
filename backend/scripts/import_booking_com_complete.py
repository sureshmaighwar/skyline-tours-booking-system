# scripts/import_booking_com_complete.py
import pandas as pd
from django.core.management.base import BaseCommand
from django.db import transaction
from apps.accounts.models import User, UserType
from apps.rooms.models import Room, RoomType
from apps.bookings.models import Reservation
from apps.payments.models import TransactionLog, TransactionType, TransactionSource
from apps.rooms.models import Platform
import re

class Command(BaseCommand):
    help = 'Import ALL Booking.com reservations from BOTH Excel files'
    
    def add_arguments(self, parser):
        parser.add_argument('excel_file_1', type=str, help='Path to first Excel file')
        parser.add_argument('excel_file_2', type=str, nargs='?', help='Path to second Excel file')
    
    @transaction.atomic
    def handle(self, *args, **options):
        # Read both Excel files
        df1 = pd.read_excel(options['excel_file_1'])
        
        if options.get('excel_file_2'):
            df2 = pd.read_excel(options['excel_file_2'])
            df = pd.concat([df1, df2], ignore_index=True)
        else:
            df = df1
        
        self.stdout.write(f'✅ Read {len(df)} rows from Excel files')
        
        # Get or create lookup objects
        customer_type = UserType.objects.get_or_create(id=4, defaults={'type': 'Customer'})[0]
        booking_com = Platform.objects.get_or_create(
            name='Booking.com', 
            defaults={'commission_rate': 0.15, 'description': 'Booking.com OTA platform'}
        )[0]
        payment_type = TransactionType.objects.get_or_create(type='Payment')[0]
        booking_source = TransactionSource.objects.get_or_create(source='Booking.com')[0]
        
        # Room mapping
        room_mapping = {
            'Single Room with Private Bathroom': '101',
            'Double Room with Private Bathroom': '102',
            'Twin Room with Bathroom': '201',
            'Suite': '301',
            'Apartment': '401',
            'Luxury Apartment 415': '415',
            'Deluxe Apartment 504': '504',
            'Premium Room': '501',
            'Five-Bedroom Deluxe Apartment ( Ideal for Large Families & Groups )': '505',
        }
        
        imported_count = 0
        skipped_count = 0
        
        for index, row in df.iterrows():
            try:
                # Create unique email
                guest_name = str(row.get('Guest name(s)', '')).strip()
                book_number = str(row.get('Book number', ''))
                email = f"{guest_name.replace(' ', '.').lower()}.{book_number}@booking.com"
                email = re.sub(r'[^a-z0-9.@]', '', email)[:254]
                
                # Create or get user
                user, created = User.objects.get_or_create(
                    email=email,
                    defaults={
                        'firstname': guest_name.split()[0] if guest_name else 'Guest',
                        'lastname': guest_name.split()[-1] if guest_name and len(guest_name.split()) > 1 else 'User',
                        'mobile': str(row.get('Phone number', '')),
                        'nationality': str(row.get('Booker country', '')),
                        'user_type': customer_type,
                        'auth_provider': 'booking_com',
                        'is_verified': True,
                        'username': email,
                    }
                )
                
                # Map room
                unit_type = str(row.get('Unit type', ''))
                room_number = room_mapping.get(unit_type, '102')
                room = Room.objects.get(room_number=room_number)
                
                # Parse price
                price_str = str(row.get('Price', '0')).replace(' USD', '').replace(',', '')
                try:
                    total_payment = float(price_str)
                except:
                    total_payment = 0.0
                
                # Determine status
                status = str(row.get('Status', 'ok')).lower()
                is_canceled = 'cancel' in status or 'fraudulent' in status or 'no_show' in status
                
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
                    guest_name=guest_name,
                    guest_email=email,
                    guest_phone=str(row.get('Phone number', '')),
                    number_of_guests=int(row.get('Adults', 1)) + int(row.get('Children', 0)),
                    payment_status='paid' if not is_canceled else 'refunded',
                    booking_status='cancelled' if is_canceled else 'confirmed',
                    notes=str(row.get('Remarks', '')),
                )
                
                # Create transaction log if not canceled
                if not is_canceled:
                    TransactionLog.objects.create(
                        reservation=reservation,
                        transaction_type=payment_type,
                        transaction_source=booking_source,
                        amount=total_payment,
                        payment_method='Credit Card',
                        transaction_status='completed',
                        notes=f'Booking.com reservation {book_number}',
                    )
                
                imported_count += 1
                
            except Exception as e:
                self.stdout.write(self.style.ERROR(f'Row {index}: {str(e)}'))
                skipped_count += 1
                continue
        
        self.stdout.write(
            self.style.SUCCESS(
                f'\n✅ Successfully imported {imported_count} reservations\n'
                f'⚠️  Skipped {skipped_count} rows due to errors'
            )
        )

