-- Verification script for BASE_SUBSCRIPTION_ID__C column addition
-- This script checks that all columns were added successfully

-- Verify column exists in PWS_SUBSCRIPTION_DATA_3
SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_schema = 'PARTNER_WEB_SERVICES_PRIVATE'
  AND table_name = 'PWS_SUBSCRIPTION_DATA_3'
  AND column_name = 'BASE_SUBSCRIPTION_ID__C';

-- Verify column exists in PWS_SUBSCRIPTION_DATA_4
SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_schema = 'PARTNER_WEB_SERVICES_PRIVATE'
  AND table_name = 'PWS_SUBSCRIPTION_DATA_4'
  AND column_name = 'BASE_SUBSCRIPTION_ID__C';

-- Verify column exists in PWS_CONTRACT_TEMP_RT
SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_schema = 'PARTNER_WEB_SERVICES_PRIVATE'
  AND table_name = 'PWS_CONTRACT_TEMP_RT'
  AND column_name = 'BASE_SUBSCRIPTION_ID__C';

-- Verify column exists in CONTRACTLINEITEM
SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_schema = 'PARTNER_WEB_SERVICES_PRIVATE'
  AND table_name = 'CONTRACTLINEITEM'
  AND column_name = 'BASE_SUBSCRIPTION_ID__C';

-- Summary check - should return 4 rows if all columns were added
SELECT COUNT(*) as columns_added
FROM information_schema.columns
WHERE table_schema = 'PARTNER_WEB_SERVICES_PRIVATE'
  AND table_name IN ('PWS_SUBSCRIPTION_DATA_3', 'PWS_SUBSCRIPTION_DATA_4', 'PWS_CONTRACT_TEMP_RT', 'CONTRACTLINEITEM')
  AND column_name = 'BASE_SUBSCRIPTION_ID__C';
