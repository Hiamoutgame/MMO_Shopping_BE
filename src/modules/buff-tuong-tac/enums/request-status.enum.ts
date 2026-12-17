export enum RequestStatus {
  PENDING = 'PENDING',
  CHECKING = 'CHECKING',
  PROCESSING = 'PROCESSING',
  COMPLETED = 'COMPLETED',
  PARTIAL_SUCCESS = 'PARTIAL_SUCCESS',
  FAILED = 'FAILED',
  CANCELLED = 'CANCELLED',
}

// Trạng thái được coi là "đang mở" - chặn request trùng target
export const OPEN_REQUEST_STATUSES = [
  RequestStatus.PENDING,
  RequestStatus.CHECKING,
  RequestStatus.PROCESSING,
];

// Chuyển đổi trạng thái hợp lệ cho admin
export const ADMIN_STATUS_TRANSITIONS: Record<RequestStatus, RequestStatus[]> =
  {
    [RequestStatus.PENDING]: [
      RequestStatus.CHECKING,
      RequestStatus.PROCESSING,
      RequestStatus.FAILED,
      RequestStatus.CANCELLED,
    ],
    [RequestStatus.CHECKING]: [
      RequestStatus.PROCESSING,
      RequestStatus.FAILED,
      RequestStatus.CANCELLED,
    ],
    [RequestStatus.PROCESSING]: [
      RequestStatus.COMPLETED,
      RequestStatus.PARTIAL_SUCCESS,
      RequestStatus.FAILED,
    ],
    [RequestStatus.COMPLETED]: [],
    [RequestStatus.PARTIAL_SUCCESS]: [],
    [RequestStatus.FAILED]: [],
    [RequestStatus.CANCELLED]: [],
  };
