-- ==========================================
-- Snowflake Enhancement Script
-- Add offeringId and offeringCode fields to subscription payments
-- ==========================================
-- Date: $(date)
-- Description: Add OFFERING_ID and OFFERING_CODE columns to support API enhancement
-- Tables affected:
--   - EDH_PWS.EDH_PWS_STAGE.TEMP_SUBSCRIPTION_PAYMENTS
--   - EDH_PWS.EDH_PWS_STAGE.SUBSCRIPTION_PAYMENTS
-- Task affected:
--   - EDH_PWS.EDH_PWS_STAGE.REFRESH_SUBSCRIPTION_PAYMENTS
-- ==========================================

-- Step 1: Add columns to TEMP_SUBSCRIPTION_PAYMENTS table
-- ==========================================
ALTER TABLE EDH_PWS.EDH_PWS_STAGE.TEMP_SUBSCRIPTION_PAYMENTS
ADD COLUMN IF NOT EXISTS OFFERING_ID VARCHAR(50) COMMENT 'Offering ID for the subscription';

ALTER TABLE EDH_PWS.EDH_PWS_STAGE.TEMP_SUBSCRIPTION_PAYMENTS
ADD COLUMN IF NOT EXISTS OFFERING_CODE VARCHAR(50) COMMENT 'Offering code for the subscription';

-- Step 2: Add columns to SUBSCRIPTION_PAYMENTS table
-- ==========================================
ALTER TABLE EDH_PWS.EDH_PWS_STAGE.SUBSCRIPTION_PAYMENTS
ADD COLUMN IF NOT EXISTS OFFERING_ID VARCHAR(50) COMMENT 'Offering ID for the subscription';

ALTER TABLE EDH_PWS.EDH_PWS_STAGE.SUBSCRIPTION_PAYMENTS
ADD COLUMN IF NOT EXISTS OFFERING_CODE VARCHAR(50) COMMENT 'Offering code for the subscription';

-- Step 3: Update the REFRESH_SUBSCRIPTION_PAYMENTS task
-- ==========================================
-- Note: This is a template for updating the task. The actual task definition
-- needs to be modified to include OFFERING_ID and OFFERING_CODE in the SELECT statement
-- and any necessary JOINs to populate these fields from source tables.

-- Example modification for the task (adjust based on actual task definition):
/*
CREATE OR REPLACE TASK EDH_PWS.EDH_PWS_STAGE.REFRESH_SUBSCRIPTION_PAYMENTS
    WAREHOUSE = 'ADP_PWS_WH'
    SCHEDULE = 'USING CRON 0 2 * * * UTC'  -- Adjust schedule as needed
    COMMENT = 'Refresh subscription payments data with offering fields'
AS
BEGIN
    -- Clear temp table
    TRUNCATE TABLE EDH_PWS.EDH_PWS_STAGE.TEMP_SUBSCRIPTION_PAYMENTS;

    -- Insert data with new offering fields
    INSERT INTO EDH_PWS.EDH_PWS_STAGE.TEMP_SUBSCRIPTION_PAYMENTS (
        -- Existing columns
        END_CUSTOMER_ACCOUNT_CSN,
        END_CUSTOMER_ACCOUNT_NAME,
        QUOTE_ID,
        QUOTE_LINE_ITEM_ID,
        SUBSCRIPTION_ID,
        OFFERING_NAME,
        -- New offering fields
        OFFERING_ID,
        OFFERING_CODE,
        -- Other existing columns...
        ORDER_NUMBER,
        ORDER_DATE,
        ID,
        INVOICE_NUMBER,
        INVOICE_CREATED_DATE,
        INVOICE_DUE_DATE,
        LINE_OF_CREDIT_INDICATOR,
        PAYMENT_METHOD,
        PAYMENT_TERMS,
        PAYER_ACCOUNT_CSN,
        PAYER_ACCOUNT_NAME,
        PAYMENT_STATUS,
        SUBSCRIPTION_STATUS,
        TERM,
        QUANTITY,
        SUBSCRIPTION_START_TS,
        SUBSCRIPTION_PERIOD_END_TS,
        EXPIRATION_TS,
        SUSPENSION_TS,
        CANCELATION_TS,
        EXPIRATION_REASON,
        SALES_PARTNER_ACCOUNT_CSN,
        ACCOUNT_PARTNER_CSN
    )
    SELECT
        -- Existing fields mapping
        sp.END_CUSTOMER_ACCOUNT_CSN,
        sp.END_CUSTOMER_ACCOUNT_NAME,
        sp.QUOTE_ID,
        sp.QUOTE_LINE_ITEM_ID,
        sp.SUBSCRIPTION_ID,
        sp.OFFERING_NAME,
        -- New offering fields - adjust source tables as needed
        COALESCE(offer.OFFERING_ID, 'OD-000000') AS OFFERING_ID,
        COALESCE(offer.OFFERING_CODE, 'UNKNOWN') AS OFFERING_CODE,
        -- Other existing fields...
        sp.ORDER_NUMBER,
        sp.ORDER_DATE,
        sp.ID,
        sp.INVOICE_NUMBER,
        sp.INVOICE_CREATED_DATE,
        sp.INVOICE_DUE_DATE,
        sp.LINE_OF_CREDIT_INDICATOR,
        sp.PAYMENT_METHOD,
        sp.PAYMENT_TERMS,
        sp.PAYER_ACCOUNT_CSN,
        sp.PAYER_ACCOUNT_NAME,
        sp.PAYMENT_STATUS,
        sp.SUBSCRIPTION_STATUS,
        sp.TERM,
        sp.QUANTITY,
        sp.SUBSCRIPTION_START_TS,
        sp.SUBSCRIPTION_PERIOD_END_TS,
        sp.EXPIRATION_TS,
        sp.SUSPENSION_TS,
        sp.CANCELATION_TS,
        sp.EXPIRATION_REASON,
        sp.SALES_PARTNER_ACCOUNT_CSN,
        sp.ACCOUNT_PARTNER_CSN
    FROM
        -- Main source table (adjust table name as needed)
        EDH_PWS.EDH_PWS_STAGE.SOURCE_SUBSCRIPTION_PAYMENTS sp
    LEFT JOIN
        -- Join with offering table to get offering_id and offering_code
        -- Adjust table name and join condition based on actual schema
        EDH_PWS.EDH_PWS_STAGE.OFFERING_MASTER offer
        ON sp.OFFERING_NAME = offer.OFFERING_NAME
    WHERE
        -- Add appropriate filters
        sp.CREATED_DATE >= DATEADD(DAY, -30, CURRENT_DATE());

    -- Replace main table data
    DELETE FROM EDH_PWS.EDH_PWS_STAGE.SUBSCRIPTION_PAYMENTS;

    INSERT INTO EDH_PWS.EDH_PWS_STAGE.SUBSCRIPTION_PAYMENTS
    SELECT * FROM EDH_PWS.EDH_PWS_STAGE.TEMP_SUBSCRIPTION_PAYMENTS;

END;
*/

-- Step 4: Sample data for testing (optional)
-- ==========================================
-- Insert sample data to test the new fields
/*
INSERT INTO EDH_PWS.EDH_PWS_STAGE.TEMP_SUBSCRIPTION_PAYMENTS (
    SUBSCRIPTION_ID,
    OFFERING_NAME,
    OFFERING_ID,
    OFFERING_CODE,
    END_CUSTOMER_ACCOUNT_CSN,
    END_CUSTOMER_ACCOUNT_NAME
) VALUES
    ('71764074112583', 'Docs', 'OD-000105', 'BM36DP', '5504783614', 'Test Customer 1'),
    ('71764074112584', '3DS Max', 'OD-000002', '3DSMAX', '5504783615', 'Test Customer 2');
*/

-- Step 5: Verify the changes
-- ==========================================
-- Check if columns were added successfully
SELECT COLUMN_NAME, DATA_TYPE, IS_NULLABLE, COLUMN_DEFAULT, COMMENT
FROM INFORMATION_SCHEMA.COLUMNS
WHERE TABLE_SCHEMA = 'EDH_PWS_STAGE'
AND TABLE_NAME IN ('TEMP_SUBSCRIPTION_PAYMENTS', 'SUBSCRIPTION_PAYMENTS')
AND COLUMN_NAME IN ('OFFERING_ID', 'OFFERING_CODE')
ORDER BY TABLE_NAME, COLUMN_NAME;

-- Sample query to test the new fields
SELECT
    SUBSCRIPTION_ID,
    OFFERING_NAME,
    OFFERING_ID,
    OFFERING_CODE,
    END_CUSTOMER_ACCOUNT_CSN
FROM EDH_PWS.EDH_PWS_STAGE.SUBSCRIPTION_PAYMENTS
WHERE OFFERING_ID IS NOT NULL
LIMIT 10;

-- ==========================================
-- DEPLOYMENT NOTES:
-- ==========================================
-- 1. Review and adjust the task definition based on actual source tables
-- 2. Ensure proper JOIN conditions for offering data
-- 3. Test with sample data before full deployment
-- 4. Update any dependent views or procedures
-- 5. Schedule task execution after deployment
-- ==========================================
