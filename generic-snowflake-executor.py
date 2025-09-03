#!/usr/bin/env python3
"""
Generic Snowflake Task Executor
Works with ANY SQL - no customization needed!

This executor automatically:
1. Reads task.json to understand what SQL to run
2. Executes all SQL files in the sql/ folder
3. Handles logging and error reporting
4. No Python coding required from users!
"""

import sys
import os
import json
import glob
from pathlib import Path

# Add the shared scripts directory to path
sys.path.append(os.path.join(os.path.dirname(__file__), '../../scripts'))
from snowflake_executor import SnowflakeExecutor

class GenericSnowflakeExecutor(SnowflakeExecutor):
    def __init__(self, task_name=None):
        # Auto-detect task name from directory structure
        if not task_name:
            # Get task name from current directory path
            current_dir = Path(__file__).parent.parent
            task_name = current_dir.name

        super().__init__(task_name)
        self.task_config = self.load_task_config()

    def load_task_config(self):
        """Load task configuration from task.json"""
        try:
            config_path = Path(__file__).parent.parent / "task.json"
            with open(config_path, 'r') as f:
                return json.load(f)
        except Exception as e:
            self.log_error(f"Failed to load task.json: {e}")
            return {}

    def execute(self):
        """Generic execution - works for any SQL task"""
        try:
            self.log_info(f"Starting generic execution for task: {self.task_name}")

            # Get SQL objects from config
            sql_objects = self.task_config.get('snowflake', {}).get('objects', [])

            if not sql_objects:
                self.log_error("No SQL objects defined in task.json")
                return False

            success_count = 0
            total_count = len(sql_objects)

            # Execute each SQL object
            for sql_obj in sql_objects:
                if not self.execute_sql_object(sql_obj):
                    self.log_error(f"Failed to execute SQL object: {sql_obj.get('name', 'unknown')}")
                    return False
                success_count += 1

            self.log_info(f"Successfully executed {success_count}/{total_count} SQL objects")

            # Execute main procedure if defined
            main_procedure = self.get_main_procedure()
            if main_procedure:
                result = self.execute_procedure(main_procedure)
                self.log_info(f"Main procedure result: {result}")

            return True

        except Exception as e:
            self.log_error(f"Generic execution failed: {str(e)}")
            return False

    def execute_sql_object(self, sql_obj):
        """Execute a single SQL object (table, procedure, view, etc.)"""
        try:
            obj_type = sql_obj.get('type', 'unknown')
            obj_name = sql_obj.get('name', 'unknown')
            sql_file = sql_obj.get('sql_file')

            if not sql_file:
                self.log_warning(f"No SQL file specified for {obj_name}")
                return True

            # Read SQL file
            sql_path = Path(__file__).parent.parent / "sql" / sql_file
            if not sql_path.exists():
                self.log_error(f"SQL file not found: {sql_file}")
                return False

            with open(sql_path, 'r') as f:
                sql_content = f.read()

            if not sql_content.strip():
                self.log_warning(f"Empty SQL file: {sql_file}")
                return True

            self.log_info(f"Executing {obj_type}: {obj_name}")

            # Execute the SQL
            if obj_type.lower() == 'procedure':
                # For procedures, just create/replace them
                self.execute_sql(sql_content)
            elif obj_type.lower() in ['table', 'view', 'ddl']:
                # For DDL operations
                self.execute_sql(sql_content)
            else:
                # Generic SQL execution
                self.execute_sql(sql_content)

            self.log_info(f"Successfully executed {obj_type}: {obj_name}")
            return True

        except Exception as e:
            self.log_error(f"Failed to execute SQL object {obj_name}: {str(e)}")
            return False

    def get_main_procedure(self):
        """Get the main procedure to execute (if any)"""
        sql_objects = self.task_config.get('snowflake', {}).get('objects', [])

        # Look for the main procedure (first procedure found)
        for obj in sql_objects:
            if obj.get('type', '').lower() == 'procedure':
                return obj.get('name')

        return None

    def execute_sql(self, sql_content):
        """Execute raw SQL content"""
        try:
            # Split by semicolons and execute each statement
            statements = [stmt.strip() for stmt in sql_content.split(';') if stmt.strip()]

            for statement in statements:
                if statement.strip():
                    self.cursor.execute(statement)

            return True
        except Exception as e:
            self.log_error(f"SQL execution failed: {str(e)}")
            raise

if __name__ == "__main__":
    # This script works for ANY task - no customization needed!
    executor = GenericSnowflakeExecutor()
    success = executor.execute()
    sys.exit(0 if success else 1)
