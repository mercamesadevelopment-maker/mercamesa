export interface AppNotification {
  id: string;
  type: 'order_new' | 'price_update' | 'rating' | 'payment' | 'store_offer_pending' | 'store_offer_reviewed' | 'delivery_update'
    | 'bank_account_corrected'
    | 'bank_account_correction_requested';
  title: string;
  msg: string;
  time: string;
  read: boolean;
  entityType?: string | null;
  entityId?: string | null;
}
