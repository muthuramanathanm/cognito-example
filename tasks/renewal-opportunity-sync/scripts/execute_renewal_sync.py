#!/usr/bin/env python3
"""
Renewal Opportunity Sync Executor
Purpose: Execute Snowflake stored procedure for renewal opportunity sync via CI/CD
Author: PWS Team
"""

import os
import sys
import logging
import json
from datetime import datetime
import snowflake.connector
from snowflake.connector import DictCursor

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

class SnowflakeExecutor:
    def __init__(self, environment='PROD'):
        """Initialize Snowflake connection based on environment"""
        self.environment = environment
        self.connection = None
        
        # Get credentials from environment variables
        self.connection_params = {
            'user': os.getenv('SNOWFLAKE_USER'),
            'password': os.getenv('SNOWFLAKE_PASSWORD'),
            'account': os.getenv('SNOWFLAKE_ACCOUNT'),
            'warehouse': os.getenv('SNOWFLAKE_WAREHOUSE', 'PWS_RT_SUBS_WH_STG'),
            'database': os.getenv('SNOWFLAKE_DATABASE', 'ADP_WORKSPACES'),
            'schema': os.getenv('SNOWFLAKE_SCHEMA', 'PARTNER_WEB_SERVICES_PRIVATE'),
            'role': os.getenv('SNOWFLAKE_ROLE', 'ADP_PARTNER_WEB_SERVICES_SYSADMIN_GROUP')
        }
        
        # Validate required parameters
        missing_params = [k for k, v in self.connection_params.items() 
                         if v is None and k in ['user', 'password', 'account']]
        if missing_params:
            raise ValueError(f"Missing required environment variables: {missing_params}")
    
    def connect(self):
        """Establish Snowflake connection"""
        try:
            logger.info(f"Connecting to Snowflake - Environment: {self.environment}")
            self.connection = snowflake.connector.connect(**self.connection_params)
            logger.info("Successfully connected to Snowflake")
            return True
        except Exception as e:
            logger.error(f"Failed to connect to Snowflake: {e}")
            return False
    
    def execute_renewal_sync(self):
        """Execute the renewal opportunity sync stored procedure"""
        if not self.connection:
            logger.error("No active Snowflake connection")
            return False
        
        try:
            cursor = self.connection.cursor(DictCursor)
            
            # Get Jenkins build info if available
            jenkins_build = os.getenv('BUILD_NUMBER')
            jenkins_job = os.getenv('JOB_NAME')
            
            # Execute the stored procedure
            logger.info("Executing renewal opportunity sync stored procedure...")
            
            procedure_call = """
            CALL ADP_WORKSPACES.PARTNER_WEB_SERVICES_PRIVATE.SP_SYNC_RENEWAL_OPPORTUNITY_NUMBERS()
            """
            
            cursor.execute(procedure_call)
            result = cursor.fetchone()
            
            if result:
                logger.info(f"Procedure execution result: {result}")
                
                # Update log with Jenkins info if available
                if jenkins_build and jenkins_job:
                    update_log_sql = """
                    UPDATE ADP_WORKSPACES.PARTNER_WEB_SERVICES_PRIVATE.TASK_EXECUTION_LOG 
                    SET jenkins_build_number = %s, jenkins_job_name = %s
                    WHERE task_name = 'SP_SYNC_RENEWAL_OPPORTUNITY_NUMBERS' 
                    AND execution_start >= DATEADD(minute, -5, CURRENT_TIMESTAMP())
                    """
                    cursor.execute(update_log_sql, (jenkins_build, jenkins_job))
                
                return True
            else:
                logger.error("No result returned from stored procedure")
                return False
                
        except Exception as e:
            logger.error(f"Error executing renewal sync: {e}")
            return False
        finally:
            cursor.close()
    
    def get_execution_summary(self):
        """Get summary of recent executions"""
        try:
            cursor = self.connection.cursor(DictCursor)
            
            summary_sql = """
            SELECT 
                execution_start,
                execution_end,
                status,
                rows_affected,
                message,
                jenkins_build_number
            FROM ADP_WORKSPACES.PARTNER_WEB_SERVICES_PRIVATE.TASK_EXECUTION_LOG 
            WHERE task_name = 'SP_SYNC_RENEWAL_OPPORTUNITY_NUMBERS'
            ORDER BY execution_start DESC 
            LIMIT 5
            """
            
            cursor.execute(summary_sql)
            results = cursor.fetchall()
            
            logger.info("Recent execution summary:")
            for row in results:
                logger.info(f"  {row['EXECUTION_START']} - {row['STATUS']} - {row['MESSAGE']}")
            
            return results
            
        except Exception as e:
            logger.error(f"Error getting execution summary: {e}")
            return []
        finally:
            cursor.close()
    
    def close(self):
        """Close Snowflake connection"""
        if self.connection:
            self.connection.close()
            logger.info("Snowflake connection closed")

def main():
    """Main execution function"""
    try:
        # Parse command line arguments
        environment = sys.argv[1] if len(sys.argv) > 1 else 'PROD'
        
        logger.info(f"Starting renewal opportunity sync - Environment: {environment}")
        
        # Initialize executor
        executor = SnowflakeExecutor(environment)
        
        # Connect to Snowflake
        if not executor.connect():
            sys.exit(1)
        
        # Execute sync
        success = executor.execute_renewal_sync()
        
        # Get execution summary
        executor.get_execution_summary()
        
        # Close connection
        executor.close()
        
        if success:
            logger.info("Renewal opportunity sync completed successfully")
            sys.exit(0)
        else:
            logger.error("Renewal opportunity sync failed")
            sys.exit(1)
            
    except Exception as e:
        logger.error(f"Unexpected error: {e}")
        sys.exit(1)

if __name__ == "__main__":
    main()