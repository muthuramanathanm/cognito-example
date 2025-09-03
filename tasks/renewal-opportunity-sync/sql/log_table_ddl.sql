-- =====================================================
-- Task Execution Log Table
-- Purpose: Track execution history for CI/CD pipeline jobs
-- =====================================================

CREATE TABLE IF NOT EXISTS ADP_WORKSPACES.PARTNER_WEB_SERVICES_PRIVATE.TASK_EXECUTION_LOG (
    log_id NUMBER AUTOINCREMENT,
    task_name VARCHAR(255) NOT NULL,
    execution_start TIMESTAMP_TZ NOT NULL,
    execution_end TIMESTAMP_TZ,
    status VARCHAR(20) NOT NULL, -- STARTED, SUCCESS, FAILED
    rows_affected INTEGER,
    message VARCHAR(1000),
    error_details VARCHAR(5000),
    jenkins_build_number INTEGER,
    jenkins_job_name VARCHAR(255),
    created_at TIMESTAMP_TZ DEFAULT CURRENT_TIMESTAMP(),
    PRIMARY KEY (log_id)
);

-- Create index for efficient querying
CREATE INDEX IF NOT EXISTS idx_task_execution_log_task_date 
ON ADP_WORKSPACES.PARTNER_WEB_SERVICES_PRIVATE.TASK_EXECUTION_LOG (task_name, execution_start);

-- Grant permissions
GRANT SELECT, INSERT, UPDATE ON ADP_WORKSPACES.PARTNER_WEB_SERVICES_PRIVATE.TASK_EXECUTION_LOG 
TO ROLE ADP_PARTNER_WEB_SERVICES_SYSADMIN_GROUP;