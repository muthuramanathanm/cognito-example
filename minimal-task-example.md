# Minimal Snowflake Task Example

## Scenario
Clean up old temporary data every day.

## Files Structure
```
tasks/daily-cleanup/
├── task.json
├── README.md
├── sql/
│   └── main_procedure.sql
└── scripts/
    └── execute_daily_cleanup.py
```

## task.json
```json
{
  "description": "Daily cleanup of temporary data older than 30 days",
  "owner": "Data Engineering Team",
  "contact": "data-eng@autodesk.com",
  "executable": true,
  "schedule": "0 2 * * *",
  "execution_script": "execute_daily_cleanup.py",
  "environments": ["dev", "stg", "prod"],
  "dependencies": [],
  "snowflake": {
    "database": "ADP_WORKSPACES",
    "schema": "PARTNER_WEB_SERVICES_PRIVATE",
    "objects": [
      {
        "type": "procedure",
        "name": "SP_DAILY_CLEANUP",
        "sql_file": "main_procedure.sql"
      }
    ]
  },
  "monitoring": {
    "enabled": true,
    "alerts": {
      "on_failure": true,
      "on_success": false
    }
  },
  "tags": ["cleanup", "maintenance", "daily"]
}
```

## sql/main_procedure.sql
```sql
CREATE OR REPLACE PROCEDURE SP_DAILY_CLEANUP()
RETURNS STRING
LANGUAGE SQL
AS
$$
DECLARE
  deleted_count INTEGER;
  result STRING;
BEGIN
  -- Delete temporary data older than 30 days
  DELETE FROM TEMP_PROCESSING_DATA
  WHERE created_date < DATEADD(DAY, -30, CURRENT_DATE());

  deleted_count := SQLROWCOUNT;

  -- Log the cleanup
  INSERT INTO TASK_EXECUTION_LOG (
    task_name,
    execution_time,
    status,
    message,
    rows_affected
  ) VALUES (
    'DAILY_CLEANUP',
    CURRENT_TIMESTAMP(),
    'SUCCESS',
    'Cleaned up old temporary data',
    deleted_count
  );

  result := 'SUCCESS: Deleted ' || deleted_count || ' old records at ' || CURRENT_TIMESTAMP();
  RETURN result;

EXCEPTION
  WHEN OTHER THEN
    INSERT INTO TASK_EXECUTION_LOG (
      task_name,
      execution_time,
      status,
      message
    ) VALUES (
      'DAILY_CLEANUP',
      CURRENT_TIMESTAMP(),
      'ERROR',
      SQLERRM
    );
    RETURN 'ERROR: ' || SQLERRM;
END;
$$;
```

## scripts/execute_daily_cleanup.py
```python
#!/usr/bin/env python3
"""
Daily Cleanup Task Executor
Removes temporary data older than 30 days
"""
import sys
import os
sys.path.append(os.path.join(os.path.dirname(__file__), '../../scripts'))

from snowflake_executor import SnowflakeExecutor

class DailyCleanupExecutor(SnowflakeExecutor):
    def __init__(self):
        super().__init__('daily-cleanup')

    def execute(self):
        """Execute the daily cleanup task"""
        try:
            self.log_info("Starting daily cleanup task")

            # Call the cleanup stored procedure
            result = self.execute_procedure('SP_DAILY_CLEANUP')

            self.log_info(f"Cleanup completed: {result}")

            # Additional validation (optional)
            if "SUCCESS" in result:
                self.log_info("Daily cleanup task completed successfully")
                return True
            else:
                self.log_error(f"Cleanup task returned unexpected result: {result}")
                return False

        except Exception as e:
            self.log_error(f"Daily cleanup task failed: {str(e)}")
            return False

if __name__ == "__main__":
    executor = DailyCleanupExecutor()
    success = executor.execute()
    sys.exit(0 if success else 1)
```

## README.md
```markdown
# Daily Cleanup Task

## Purpose
Automatically removes temporary processing data older than 30 days to maintain database performance and storage efficiency.

## Schedule
- **Frequency**: Daily at 2:00 AM
- **Cron**: `0 2 * * *`

## What it does
1. Deletes records from `TEMP_PROCESSING_DATA` table older than 30 days
2. Logs execution results to `TASK_EXECUTION_LOG`
3. Returns count of deleted records

## SQL Objects
- `SP_DAILY_CLEANUP` - Main cleanup stored procedure

## Dependencies
- `TEMP_PROCESSING_DATA` table must exist
- `TASK_EXECUTION_LOG` table must exist

## Contact
- **Owner**: Data Engineering Team
- **Email**: data-eng@autodesk.com

## Monitoring
- Alerts on failure only
- Check `TASK_EXECUTION_LOG` for execution history
```

## Deployment Commands
```bash
# 1. Create the task
mkdir -p tasks/daily-cleanup/{sql,scripts}

# 2. Add the 4 files above

# 3. Deploy
git add tasks/daily-cleanup/
git commit -m "Add daily cleanup task"
git push origin main

# 4. Jenkins will automatically:
#    - Discover the new task
#    - Deploy SP_DAILY_CLEANUP to Snowflake
#    - Schedule it to run daily at 2 AM
#    - Make it available for manual execution
```

## Result
- ✅ Automatic daily cleanup at 2 AM
- ✅ Logging and monitoring
- ✅ Manual execution available in Jenkins
- ✅ Multi-environment support (dev/stg/prod)
