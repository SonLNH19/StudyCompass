-- Phần file chưa đọc được dù đã xử lý xong, ví dụ trang PDF không có lớp chữ.
ALTER TABLE sources ADD COLUMN warning text;
-- Số lần bộ đọc chết khi đang đọc file này.
ALTER TABLE jobs ADD COLUMN attempts integer NOT NULL DEFAULT 0;

GRANT UPDATE (warning) ON sources TO studycompass_app;
GRANT UPDATE (location), DELETE ON chunks TO studycompass_app;
