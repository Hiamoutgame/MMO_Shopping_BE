export enum OrderType {
  STANDARD = 'STANDARD',
  /** Legacy: hệ support code đã gỡ, không còn tạo mới. Giữ để đọc order cũ trong DB. */
  SUPPORT_CODE = 'SUPPORT_CODE',
}
