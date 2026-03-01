export type Room = {
  uuid: string;
  room_number: string;
  price_per_night: string;
  status?: string;
};

export type Booking = {
  uuid: string;
  booking_reference: string;
  check_in_date: string;
  check_out_date: string;
  total_price: string;
  booking_status: string;
};

export {};
