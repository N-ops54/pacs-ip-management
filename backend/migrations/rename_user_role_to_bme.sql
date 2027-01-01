BEGIN;

DO $$
DECLARE
  role_check RECORD;
  user_role_id SMALLINT;
  bme_role_id SMALLINT;
BEGIN
  -- Discover and remove any existing role_name check without assuming its name.
  FOR role_check IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'roles'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%role_name%'
  LOOP
    EXECUTE format('ALTER TABLE roles DROP CONSTRAINT %I', role_check.conname);
  END LOOP;

  SELECT id INTO user_role_id FROM roles WHERE role_name = 'USER';
  SELECT id INTO bme_role_id FROM roles WHERE role_name = 'BME';

  -- Keep the old USER role ID when both names already exist; move associations
  -- from the redundant BME row first so every account remains intact.
  IF user_role_id IS NOT NULL AND bme_role_id IS NOT NULL AND user_role_id <> bme_role_id THEN
    UPDATE users SET role_id = user_role_id WHERE role_id = bme_role_id;
    DELETE FROM roles WHERE id = bme_role_id;
    bme_role_id := NULL;
  END IF;

  IF user_role_id IS NOT NULL THEN
    UPDATE roles SET role_name = 'BME' WHERE id = user_role_id;
  ELSIF bme_role_id IS NULL THEN
    INSERT INTO roles (role_name) VALUES ('BME') ON CONFLICT (role_name) DO NOTHING;
  END IF;

  ALTER TABLE roles
    ADD CONSTRAINT roles_role_name_check
    CHECK (role_name IN ('ADMIN', 'BME'));
END $$;

COMMIT;
