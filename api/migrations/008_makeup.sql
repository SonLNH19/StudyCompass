-- Buổi bù người học đã chọn: {"YYYY-MM-DD": số phút}. Lưu để mọi lần xếp lại sau vẫn giữ, vì ngày này có thể nằm ngoài ngày học.
ALTER TABLE schedules ADD COLUMN extra_days jsonb NOT NULL DEFAULT '{}';
GRANT UPDATE (extra_days) ON schedules TO studycompass_app;
