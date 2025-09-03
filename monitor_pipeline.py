#!/usr/bin/env python3
"""
Monitor Pipeline Results
Purpose: Check Snowflake objects created by Jenkins pipeline
"""

import os
import sys
import snowflake.connector
from datetime import datetime

def check_pipeline_objects():
    """Check if pipeline created the required Snowflake objects"""
    
    print("🔍 Checking Pipeline Deployment Results...")
    print("=" * 50)
    
    try:
        # Connect to Snowflake
        conn = snowflake.connector.connect(
            user=os.getenv('SNOWFLAKE_USER'),
            password=os.getenv('SNOWFLAKE_PASSWORD'),
            account=os.getenv('SNOWFLAKE_ACCOUNT'),
            warehouse=os.getenv('SNOWFLAKE_WAREHOUSE', 'PWS_RT_SUBS_WH_STG'),
            database=os.getenv('SNOWFLAKE_DATABASE', 'ADP_WORKSPACES'),
            schema=os.getenv('SNOWFLAKE_SCHEMA', 'PARTNER_WEB_SERVICES_PRIVATE'),
            role=os.getenv('SNOWFLAKE_ROLE', 'ADP_PARTNER_WEB_SERVICES_SYSADMIN_GROUP')
        )
        
        cursor = conn.cursor()
        
        # Check 1: Log table exists
        print("\n📋 Checking Execution Log Table...")
        cursor.execute("""
            SELECT COUNT(*) 
            FROM INFORMATION_SCHEMA.TABLES 
            WHERE TABLE_SCHEMA = 'PARTNER_WEB_SERVICES_PRIVATE' 
            AND TABLE_NAME = 'TASK_EXECUTION_LOG'
        """)
        
        table_exists = cursor.fetchone()[0] > 0
        if table_exists:
            print("✅ TASK_EXECUTION_LOG table exists")
            
            # Check recent executions
            cursor.execute("""
                SELECT 
                    task_name,
                    execution_start,
                    status,
                    rows_affected,
                    jenkins_build_number
                FROM ADP_WORKSPACES.PARTNER_WEB_SERVICES_PRIVATE.TASK_EXECUTION_LOG 
                WHERE task_name = 'SP_SYNC_RENEWAL_OPPORTUNITY_NUMBERS'
                ORDER BY execution_start DESC 
                LIMIT 5
            """)
            
            executions = cursor.fetchall()
            if executions:
                print(f"📊 Found {len(executions)} recent executions:")
                for exec_data in executions:
                    print(f"   {exec_data[1]} - {exec_data[2]} - Build #{exec_data[4] or 'N/A'}")
            else:
                print("⚠️  No executions found yet")
        else:
            print("❌ TASK_EXECUTION_LOG table not found")
        
        # Check 2: Stored procedure exists
        print("\n🔧 Checking Stored Procedure...")
        cursor.execute("""
            SELECT COUNT(*) 
            FROM INFORMATION_SCHEMA.PROCEDURES 
            WHERE PROCEDURE_SCHEMA = 'PARTNER_WEB_SERVICES_PRIVATE' 
            AND PROCEDURE_NAME = 'SP_SYNC_RENEWAL_OPPORTUNITY_NUMBERS'
        """)
        
        proc_exists = cursor.fetchone()[0] > 0
        if proc_exists:
            print("✅ SP_SYNC_RENEWAL_OPPORTUNITY_NUMBERS stored procedure exists")
        else:
            print("❌ Stored procedure not found")
        
        # Check 3: Original task status
        print("\n🎯 Checking Original Task Status...")
        cursor.execute("""
            SHOW TASKS IN ADP_WORKSPACES.PARTNER_WEB_SERVICES_PRIVATE
        """)
        
        tasks = cursor.fetchall()
        renewal_task = None
        
        for task in tasks:
            if task[1] == 'UPDT_RENEWALOPPTY_NUMBER':
                renewal_task = task
                break
        
        if renewal_task:
            task_state = renewal_task[8]
            print(f"✅ Original task found - Status: {task_state}")
            if task_state == 'SUSPENDED':
                print("✅ Original task properly suspended (good for CI/CD)")
            else:
                print("⚠️  Original task is still STARTED - consider suspending")
        else:
            print("❌ Original task 'UPDT_RENEWALOPPTY_NUMBER' not found")
        
        # Summary
        print("\n" + "=" * 50)
        print("📊 PIPELINE VALIDATION SUMMARY")
        print("=" * 50)
        
        if table_exists and proc_exists:
            print("🎉 Pipeline deployment SUCCESSFUL!")
            print("✅ All required objects created")
            print("✅ Ready for automated execution")
        else:
            print("⚠️  Pipeline deployment INCOMPLETE")
            print("❌ Some objects missing - check Jenkins logs")
        
        cursor.close()
        conn.close()
        
    except Exception as e:
        print(f"❌ Error checking pipeline objects: {e}")
        return False
    
    return table_exists and proc_exists

if __name__ == "__main__":
    success = check_pipeline_objects()
    sys.exit(0 if success else 1)