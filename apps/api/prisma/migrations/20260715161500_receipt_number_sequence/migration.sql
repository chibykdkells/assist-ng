-- Receipt numbers must be unique and gapless-ish under concurrency. Deriving one
-- from COUNT(*)+1 races: two payments landing together both read the same count,
-- both build the same id, and the unique index fails one of them — on a money
-- path. A sequence hands out numbers atomically instead.
CREATE SEQUENCE IF NOT EXISTS p2p_receipt_number_seq AS BIGINT START WITH 1 INCREMENT BY 1;

-- Start past the numbers the previous migration already backfilled so a new
-- payment can't be handed an id an existing receipt is using.
SELECT setval(
  'p2p_receipt_number_seq',
  GREATEST((SELECT COUNT(*) FROM "P2PRepayment"), 1)
);
