BEGIN;

CREATE TABLE IF NOT EXISTS public.department_notifications (
    id SERIAL PRIMARY KEY,
    notification_id INTEGER NOT NULL,
    department VARCHAR NOT NULL,
    CONSTRAINT uq_department_notifications_notification_department
        UNIQUE (notification_id, department)
);

COMMIT;
