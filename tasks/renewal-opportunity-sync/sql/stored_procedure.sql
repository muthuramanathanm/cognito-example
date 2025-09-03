-- =====================================================
-- Renewal Opportunity Number Sync Stored Procedure
-- Purpose: Sync renewal opportunity numbers from SFDC to local ASSET table
-- Schedule: Every 2 hours via Jenkins CI/CD
-- =====================================================

CREATE OR REPLACE PROCEDURE ADP_WORKSPACES.PARTNER_WEB_SERVICES_PRIVATE.SP_SYNC_RENEWAL_OPPORTUNITY_NUMBERS()
RETURNS STRING
LANGUAGE SQL
EXECUTE AS CALLER
AS
$$
DECLARE
    rows_updated INTEGER;
    execution_start TIMESTAMP := CURRENT_TIMESTAMP();
    result_message STRING;
BEGIN
    -- Log start of execution
    INSERT INTO ADP_WORKSPACES.PARTNER_WEB_SERVICES_PRIVATE.TASK_EXECUTION_LOG
    (task_name, execution_start, status, message)
    VALUES ('SP_SYNC_RENEWAL_OPPORTUNITY_NUMBERS', :execution_start, 'STARTED', 'Beginning renewal opportunity sync');
    
    -- Main sync logic
    MERGE INTO ADP_WORKSPACES.PARTNER_WEB_SERVICES_PRIVATE.ASSET__C b
    USING (
        SELECT * FROM BSD_PUBLISH.SFDC_PRIVATE.ASSET__C
    ) a
    ON TRIM(a.ID) = TRIM(b.ID)
    WHEN MATCHED AND (
        a.RENEWAL_OPPORTUNITY_NUMBER__C IS DISTINCT FROM b.RENEWAL_OPPORTUNITY_NUMBER__C
    )
    THEN UPDATE SET
        b.RENEWAL_OPPORTUNITY_NUMBER__C = a.RENEWAL_OPPORTUNITY_NUMBER__C;
    
    -- Get number of rows updated
    rows_updated := SQL_ROWCOUNT;
    
    -- Create result message
    result_message := 'SUCCESS: Updated ' || rows_updated || ' renewal opportunity numbers';
    
    -- Log successful completion
    INSERT INTO ADP_WORKSPACES.PARTNER_WEB_SERVICES_PRIVATE.TASK_EXECUTION_LOG
    (task_name, execution_start, execution_end, status, rows_affected, message)
    VALUES ('SP_SYNC_RENEWAL_OPPORTUNITY_NUMBERS', :execution_start, CURRENT_TIMESTAMP(), 'SUCCESS', :rows_updated, :result_message);
    
    RETURN result_message;
    
EXCEPTION
    WHEN OTHER THEN
        -- Log error
        INSERT INTO ADP_WORKSPACES.PARTNER_WEB_SERVICES_PRIVATE.TASK_EXECUTION_LOG
        (task_name, execution_start, execution_end, status, message, error_details)
        VALUES ('SP_SYNC_RENEWAL_OPPORTUNITY_NUMBERS', :execution_start, CURRENT_TIMESTAMP(), 'FAILED', 
                'ERROR: ' || SQLERRM, SQLSTATE || ': ' || SQLERRM);
        
        -- Re-raise the exception
        RAISE;
END;
$$;