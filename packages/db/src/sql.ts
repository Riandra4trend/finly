// Database-level ledger invariants (ADR-008, DATA_MODEL section 4), applied
// after every schema bootstrap. Idempotent.
export const POST_SCHEMA_SQL: readonly string[] = [
  // Every journal entry's lines sum to zero per currency, checked at commit.
  `CREATE OR REPLACE FUNCTION finly_check_entry_balance() RETURNS trigger AS $$
   DECLARE
     off_currency text;
   BEGIN
     SELECT currency INTO off_currency
       FROM journal_lines
      WHERE journal_entry_id = NEW.journal_entry_id
      GROUP BY currency
     HAVING SUM(amount_minor) <> 0
      LIMIT 1;
     IF FOUND THEN
       RAISE EXCEPTION 'journal entry % does not balance in %', NEW.journal_entry_id, off_currency
         USING ERRCODE = '23514';
     END IF;
     RETURN NULL;
   END $$ LANGUAGE plpgsql`,
  `DROP TRIGGER IF EXISTS journal_lines_balance ON journal_lines`,
  `CREATE CONSTRAINT TRIGGER journal_lines_balance
     AFTER INSERT ON journal_lines
     DEFERRABLE INITIALLY DEFERRED
     FOR EACH ROW EXECUTE FUNCTION finly_check_entry_balance()`,
  // Posted lines are never edited or deleted; corrections are new entries.
  `CREATE OR REPLACE FUNCTION finly_reject_line_change() RETURNS trigger AS $$
   BEGIN
     RAISE EXCEPTION 'journal lines are immutable' USING ERRCODE = '42501';
   END $$ LANGUAGE plpgsql`,
  `DROP TRIGGER IF EXISTS journal_lines_immutable ON journal_lines`,
  `CREATE TRIGGER journal_lines_immutable
     BEFORE UPDATE OR DELETE ON journal_lines
     FOR EACH ROW EXECUTE FUNCTION finly_reject_line_change()`,
  // Line amounts are never zero; a line's currency matches its account's.
  `CREATE OR REPLACE FUNCTION finly_check_line() RETURNS trigger AS $$
   DECLARE
     acct_currency text;
     acct_owner uuid;
   BEGIN
     IF NEW.amount_minor = 0 THEN
       RAISE EXCEPTION 'journal line amount must not be zero' USING ERRCODE = '23514';
     END IF;
     SELECT currency, owner_user_id INTO acct_currency, acct_owner FROM ledger_accounts WHERE id = NEW.ledger_account_id;
     IF acct_currency IS DISTINCT FROM NEW.currency OR acct_owner IS DISTINCT FROM NEW.owner_user_id THEN
       RAISE EXCEPTION 'journal line account does not match owner or currency' USING ERRCODE = '23514';
     END IF;
     RETURN NEW;
   END $$ LANGUAGE plpgsql`,
  `DROP TRIGGER IF EXISTS journal_lines_check ON journal_lines`,
  `CREATE TRIGGER journal_lines_check
     BEFORE INSERT ON journal_lines
     FOR EACH ROW EXECUTE FUNCTION finly_check_line()`,
];
