ALTER TABLE public.todos ADD COLUMN repeat text NOT NULL DEFAULT 'none' CHECK (repeat IN ('none','daily','weekdays','weekly','monthly'));
ALTER TABLE public.courses ADD COLUMN weekly_target_minutes integer CHECK (weekly_target_minutes IS NULL OR weekly_target_minutes >= 0);
