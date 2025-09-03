#!/usr/bin/env python3
"""
Ultra-Simple Snowflake Task Setup
Creates a new task with minimal user input - just SQL and basic info!

Usage:
    python3 ultra-simple-setup.py

This script:
1. Asks for minimal info (task name, description, email)
2. Creates folder structure
3. Copies generic executor (no customization needed)
4. Creates template files
5. User just needs to add their SQL!
"""

import os
import sys
import shutil
from pathlib import Path

def create_ultra_simple_task():
    print("🚀 Ultra-Simple Snowflake Task Creator")
    print("=" * 50)

    # Get minimal required info
    task_name = input("📝 Task name (kebab-case, e.g., 'data-sync'): ").strip()
    if not task_name:
        print("❌ Task name is required")
        return False

    description = input("📄 Brief description: ").strip()
    if not description:
        description = f"Automated {task_name} task"

    email = input("📧 Your email: ").strip()
    if not email:
        print("❌ Email is required")
        return False

    team = input("👥 Team name (optional): ").strip()
    if not team:
        team = "Data Team"

    # Create task directory
    task_dir = Path(f"tasks/{task_name}")
    if task_dir.exists():
        print(f"❌ Task '{task_name}' already exists")
        return False

    print(f"\n📁 Creating task: {task_name}")

    # Create directory structure
    task_dir.mkdir(parents=True)
    (task_dir / "sql").mkdir()
    (task_dir / "scripts").mkdir()

    # Generate procedure name
    procedure_name = f"SP_{task_name.upper().replace('-', '_')}"

    # Create task.json
    task_config = {
        "description": description,
        "owner": team,
        "contact": email,
        "executable": True,
        "schedule": "manual",
        "execution_script": "generic_executor.py",
        "environments": ["dev"],
        "dependencies": [],
        "snowflake": {
            "database": "ADP_WORKSPACES",
            "schema": "PARTNER_WEB_SERVICES_PRIVATE",
            "objects": [
                {
                    "type": "procedure",
                    "name": procedure_name,
                    "sql_file": "main.sql"
                }
            ]
        },
        "monitoring": {
            "enabled": True,
            "alerts": {
                "on_failure": True,
                "on_success": False
            }
        },
        "tags": ["automated", task_name]
    }

    # Write task.json
    import json
    with open(task_dir / "task.json", 'w') as f:
        json.dump(task_config, f, indent=2)

    # Copy generic executor (no customization needed!)
    generic_executor_content = '''#!/usr/bin/env python3
"""
Generic Snowflake Task Executor - NO CUSTOMIZATION NEEDED!
This script automatically executes any SQL defined in task.json
"""

import sys
import os
import json
from pathlib import Path

# Add shared scripts to path
sys.path.append(os.path.join(os.path.dirname(__file__), '../../scripts'))
from snowflake_executor import SnowflakeExecutor

class GenericExecutor(SnowflakeExecutor):
    def __init__(self):
        # Auto-detect task name from directory
        task_name = Path(__file__).parent.parent.name
        super().__init__(task_name)

        # Load task configuration
        config_path = Path(__file__).parent.parent / "task.json"
        with open(config_path, 'r') as f:
            self.config = json.load(f)

    def execute(self):
        """Generic execution - works for ANY SQL task"""
        try:
            self.log_info(f"Starting execution for: {self.task_name}")

            # Execute all SQL objects defined in config
            for obj in self.config.get('snowflake', {}).get('objects', []):
                if not self.execute_sql_object(obj):
                    return False

            # Execute main procedure if it exists
            main_proc = self.get_main_procedure()
            if main_proc:
                result = self.execute_procedure(main_proc)
                self.log_info(f"Procedure result: {result}")

            self.log_info("Task completed successfully")
            return True

        except Exception as e:
            self.log_error(f"Task failed: {str(e)}")
            return False

    def execute_sql_object(self, obj):
        """Execute SQL object (procedure, table, etc.)"""
        try:
            sql_file = obj.get('sql_file')
            obj_name = obj.get('name')

            if not sql_file:
                return True

            # Read and execute SQL file
            sql_path = Path(__file__).parent.parent / "sql" / sql_file
            if sql_path.exists():
                with open(sql_path, 'r') as f:
                    sql_content = f.read()

                if sql_content.strip():
                    self.log_info(f"Executing: {obj_name}")
                    self.execute_sql(sql_content)
                    self.log_info(f"Successfully executed: {obj_name}")

            return True
        except Exception as e:
            self.log_error(f"Failed to execute {obj.get('name', 'unknown')}: {str(e)}")
            return False

    def get_main_procedure(self):
        """Get main procedure name to execute"""
        for obj in self.config.get('snowflake', {}).get('objects', []):
            if obj.get('type') == 'procedure':
                return obj.get('name')
        return None

if __name__ == "__main__":
    executor = GenericExecutor()
    success = executor.execute()
    sys.exit(0 if success else 1)
'''

    # Write generic executor
    with open(task_dir / "scripts" / "generic_executor.py", 'w') as f:
        f.write(generic_executor_content)

    # Create SQL template
    sql_template = f'''-- {procedure_name}
-- TODO: Replace this with your actual SQL logic

CREATE OR REPLACE PROCEDURE {procedure_name}()
RETURNS STRING
LANGUAGE SQL
AS
$$
DECLARE
  result STRING;
BEGIN
  -- TODO: Add your SQL logic here
  -- Example:
  -- INSERT INTO target_table SELECT * FROM source_table WHERE condition;

  result := 'SUCCESS: {procedure_name} completed at ' || CURRENT_TIMESTAMP();
  RETURN result;

EXCEPTION
  WHEN OTHER THEN
    RETURN 'ERROR: ' || SQLERRM;
END;
$$;
'''

    # Write SQL template
    with open(task_dir / "sql" / "main.sql", 'w') as f:
        f.write(sql_template)

    # Create README
    readme_content = f'''# {task_name.title()} Task

## Description
{description}

## What to do next:
1. **Edit `sql/main.sql`** - Add your actual SQL logic
2. **Commit and push** - Jenkins will automatically deploy
3. **That's it!** No Python coding required.

## Files:
- `task.json` - Configuration (already set up)
- `sql/main.sql` - **EDIT THIS** with your SQL
- `scripts/generic_executor.py` - Generic executor (no changes needed)

## Contact:
- **Owner**: {team}
- **Email**: {email}

## Deployment:
```bash
# After editing sql/main.sql:
git add .
git commit -m "Add {task_name} task"
git push
```

Jenkins will automatically:
- Deploy your SQL to Snowflake
- Make it available for execution
- Set up monitoring and logging
'''

    with open(task_dir / "README.md", 'w') as f:
        f.write(readme_content)

    print("✅ Task created successfully!")
    print(f"\n📋 Next steps:")
    print(f"1. cd tasks/{task_name}")
    print(f"2. Edit sql/main.sql with your SQL logic")
    print(f"3. git add . && git commit -m 'Add {task_name}' && git push")
    print(f"4. Done! Jenkins will auto-deploy")

    print(f"\n📁 Created files:")
    print(f"   tasks/{task_name}/task.json")
    print(f"   tasks/{task_name}/sql/main.sql ← EDIT THIS")
    print(f"   tasks/{task_name}/scripts/generic_executor.py")
    print(f"   tasks/{task_name}/README.md")

    return True

if __name__ == "__main__":
    create_ultra_simple_task()
