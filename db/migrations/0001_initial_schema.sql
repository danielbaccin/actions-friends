-- Actions Friends - initial schema
-- PostgreSQL 16+
BEGIN;

CREATE TABLE actions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug varchar(120) NOT NULL UNIQUE,
  name varchar(160) NOT NULL,
  description text,
  prize_description text NOT NULL,
  image_url text,
  start_number integer NOT NULL DEFAULT 0,
  end_number integer NOT NULL,
  unit_price numeric(12,2) NOT NULL CHECK (unit_price > 0),
  pix_key text,
  pix_holder_name varchar(160),
  draw_date timestamptz,
  notes text,
  status varchar(20) NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'active', 'closed', 'cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (start_number >= 0 AND end_number >= start_number)
);

CREATE TABLE participants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(160) NOT NULL,
  phone varchar(30) NOT NULL,
  phone_normalized varchar(20) NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE sales (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  action_id uuid NOT NULL REFERENCES actions(id),
  participant_id uuid NOT NULL REFERENCES participants(id),
  quantity integer NOT NULL CHECK (quantity > 0),
  unit_price numeric(12,2) NOT NULL CHECK (unit_price > 0),
  total_amount numeric(12,2) NOT NULL CHECK (total_amount > 0),
  status varchar(20) NOT NULL DEFAULT 'confirmed'
    CHECK (status IN ('pending', 'confirmed', 'cancelled')),
  payment_reference text,
  notes text,
  confirmed_at timestamptz DEFAULT now(),
  cancelled_at timestamptz,
  cancellation_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (total_amount = quantity * unit_price),
  CHECK (
    (status <> 'confirmed' OR confirmed_at IS NOT NULL)
    AND (status <> 'cancelled' OR cancelled_at IS NOT NULL)
  )
);

CREATE TABLE action_numbers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  action_id uuid NOT NULL REFERENCES actions(id),
  number integer NOT NULL,
  status varchar(20) NOT NULL DEFAULT 'available'
    CHECK (status IN ('available', 'sold', 'blocked')),
  sale_id uuid REFERENCES sales(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (action_id, number),
  CHECK (
    (status = 'sold' AND sale_id IS NOT NULL)
    OR (status IN ('available', 'blocked') AND sale_id IS NULL)
  )
);

CREATE INDEX idx_action_numbers_available
  ON action_numbers (action_id, number)
  WHERE status = 'available';
CREATE INDEX idx_sales_action_status ON sales (action_id, status);
CREATE INDEX idx_sales_participant ON sales (participant_id);
CREATE INDEX idx_sales_created_at ON sales (created_at DESC);

CREATE TABLE action_results (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  action_id uuid NOT NULL UNIQUE REFERENCES actions(id),
  winning_number integer NOT NULL,
  winner_participant_id uuid NOT NULL REFERENCES participants(id),
  draw_date timestamptz NOT NULL DEFAULT now(),
  draw_reference text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (action_id, winning_number)
    REFERENCES action_numbers(action_id, number)
);

CREATE TABLE audit_logs (
  id bigserial PRIMARY KEY,
  action_id uuid REFERENCES actions(id),
  sale_id uuid REFERENCES sales(id),
  event_type varchar(80) NOT NULL,
  description text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Materialize every number in the configured inclusive range when an action is created.
CREATE FUNCTION populate_action_numbers() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO action_numbers (action_id, number)
  SELECT NEW.id, number_value
  FROM generate_series(NEW.start_number, NEW.end_number) AS series(number_value);
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_actions_populate_numbers
AFTER INSERT ON actions
FOR EACH ROW EXECUTE FUNCTION populate_action_numbers();

CREATE FUNCTION set_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_actions_updated_at BEFORE UPDATE ON actions
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_participants_updated_at BEFORE UPDATE ON participants
FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_sales_updated_at BEFORE UPDATE ON sales
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

COMMIT;
