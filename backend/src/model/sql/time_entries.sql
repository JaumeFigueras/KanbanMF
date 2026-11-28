
CREATE TABLE time_entries (
	id UUID NOT NULL, 
	user_id UUID NOT NULL, 
	started_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	ended_at TIMESTAMP WITH TIME ZONE, 
	board_id UUID, 
	list_id UUID, 
	card_id UUID, 
	board_name VARCHAR(255) NOT NULL, 
	card_name VARCHAR(255) NOT NULL, 
	labels JSONB DEFAULT '[]' NOT NULL, 
	comment TEXT, 
	paused BOOLEAN DEFAULT 'false' NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
	updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
	PRIMARY KEY (id), 
	CONSTRAINT ck_time_entries_end_after_start CHECK (ended_at IS NULL OR ended_at > started_at), 
	CONSTRAINT ck_time_entries_paused_has_ended CHECK (NOT paused OR ended_at IS NOT NULL), 
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
)
WITH (OIDS = FALSE);
CREATE INDEX ix_time_entries_user_id ON time_entries (user_id);
CREATE INDEX ix_time_entries_user_id_started_at ON time_entries (user_id, started_at);
CREATE INDEX ix_time_entries_id ON time_entries (id);
CREATE UNIQUE INDEX ux_time_entries_one_running_per_user ON time_entries (user_id) WHERE ended_at IS NULL;
CREATE UNIQUE INDEX ux_time_entries_one_paused_per_user ON time_entries (user_id) WHERE paused;
ALTER TABLE public.time_entries OWNER TO kanbanmf_user;
GRANT SELECT on public.time_entries to kanbanmf_remoteuser;