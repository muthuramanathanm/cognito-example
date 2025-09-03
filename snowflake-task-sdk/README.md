# @autodesk/snowflake-task-sdk

A Node.js SDK for Snowflake task automation with validation, execution, and monitoring capabilities.

## Installation

```bash
npm install @autodesk/snowflake-task-sdk
```

## Features

- **SQL Validation**: Validate SQL scripts, rollback scripts, and verification queries
- **Snowflake Connection**: Manage connections with environment variables or AWS SSM/Secrets Manager
- **Task Execution**: Execute DDL, DML, stored procedures, and mixed SQL tasks
- **Error Handling**: Smart error handling with configurable ignore patterns
- **Monitoring & Logging**: Built-in execution logging and monitoring
- **Rollback Support**: Execute rollback scripts for safe deployments
- **Environment Support**: Multi-environment support (dev, staging, prod)

## Quick Start

### Basic Usage

```typescript
import { SnowflakeTaskSDK } from '@autodesk/snowflake-task-sdk';

const sdk = new SnowflakeTaskSDK('dev');

// Execute a task from directory containing task.json and sql files
const result = await sdk.executeTaskFromDirectory('./my-task');

if (result.success) {
  console.log('Task executed successfully');
} else {
  console.error('Task failed:', result.error);
}
```

### Task Directory Structure

Your API should organize SQL tasks like this:

```
your-api/
├── sql-tasks/
│   ├── add-new-columns/
│   │   ├── task.json
│   │   └── sql/
│   │       ├── main.sql
│   │       ├── rollback.sql
│   │       └── verify.sql
│   └── update-procedures/
│       ├── task.json
│       └── sql/
│           ├── main.sql
│           ├── rollback.sql
│           └── verify.sql
└── src/
    └── deploy-handler.js
```

### In Your Node.js API

```javascript
// In your API deployment handler
const { SnowflakeTaskSDK } = require('@autodesk/snowflake-task-sdk');

async function deployDatabase() {
  const sdk = new SnowflakeTaskSDK(process.env.NODE_ENV || 'dev');

  try {
    // Validate all tasks first
    const validationResults = await sdk.validateAllTasks('./sql-tasks');
    const allValid = validationResults.every(result => result.valid);

    if (!allValid) {
      throw new Error('Task validation failed');
    }

    // Execute tasks
    const taskDirs = ['./sql-tasks/add-new-columns', './sql-tasks/update-procedures'];

    for (const taskDir of taskDirs) {
      const result = await sdk.executeTaskFromDirectory(taskDir);

      if (!result.success) {
        // Rollback on failure
        await sdk.rollbackTask(taskDir);
        throw new Error(`Task failed: ${result.error}`);
      }

      // Verify deployment
      const verifyResult = await sdk.verifyTask(taskDir);
      if (!verifyResult.success) {
        console.warn('Verification failed but task succeeded');
      }
    }

    console.log('All database tasks completed successfully');

  } catch (error) {
    console.error('Database deployment failed:', error);
    process.exit(1);
  }
}
```

### Express.js Integration Example

```javascript
const express = require('express');
const { SnowflakeTaskSDK } = require('@autodesk/snowflake-task-sdk');

const app = express();
const sdk = new SnowflakeTaskSDK(process.env.NODE_ENV);

// Deploy database changes endpoint
app.post('/api/deploy/database', async (req, res) => {
  try {
    const taskDir = `./sql-tasks/${req.body.taskName}`;

    // Validate first
    const validation = await sdk.validateTask(taskDir);
    if (!validation.valid) {
      return res.status(400).json({
        error: 'Validation failed',
        details: validation.errors
      });
    }

    // Execute
    const result = await sdk.executeTaskFromDirectory(taskDir);

    res.json({
      success: result.success,
      duration: result.duration,
      error: result.error
    });

  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get task execution logs
app.get('/api/tasks/:taskName/logs', async (req, res) => {
  try {
    const logs = await sdk.getTaskLogs(req.params.taskName, 10);
    res.json(logs);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});
```

## Configuration

### Environment Variables

```bash
# Required
SNOWFLAKE_USER=your-service-account
SNOWFLAKE_PASSWORD=your-password
SNOWFLAKE_ACCOUNT=your-account.region

# Optional (with defaults)
SNOWFLAKE_ROLE=ADP_PARTNER_WEB_SERVICES_SYSADMIN_GROUP
SNOWFLAKE_DATABASE=ADP_WORKSPACES
SNOWFLAKE_SCHEMA=PARTNER_WEB_SERVICES_PRIVATE
SNOWFLAKE_WAREHOUSE=your-warehouse

# Logging
LOG_LEVEL=info
```

### AWS Configuration (Optional)

```typescript
const sdk = new SnowflakeTaskSDK('prod', {
  useSSM: true,
  region: 'us-east-1',
  ssmParameterPrefix: '/snowflake/prod'
});
```

### Task Configuration (task.json)

```json
{
  "description": "Add BASE_SUBSCRIPTION_ID__C column to PWS tables",
  "owner": "PWS Team",
  "contact": "pws-team@autodesk.com",
  "executable": true,
  "schedule": "manual",
  "environments": ["dev", "stg", "prod"],
  "dependencies": [],
  "snowflake": {
    "database": "ADP_WORKSPACES",
    "schema": "PARTNER_WEB_SERVICES_PRIVATE",
    "objects": [
      {
        "type": "ddl",
        "name": "ADD_BASE_SUBSCRIPTION_COLUMNS",
        "sql_file": "main.sql"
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
  "tags": ["automated", "pws", "ddl"]
}
```

## API Reference

### SnowflakeTaskSDK

Main SDK class providing all functionality.

#### Methods

- `executeTaskFromDirectory(taskDir: string): Promise<ExecutionResult>`
- `rollbackTask(taskDir: string): Promise<ExecutionResult>`
- `verifyTask(taskDir: string): Promise<ExecutionResult>`
- `validateTask(taskDir: string): Promise<ValidationResult>`
- `validateAllTasks(tasksDir: string): Promise<ValidationResult[]>`
- `executeSql(sql: string): Promise<any>`
- `testConnection(): Promise<boolean>`
- `getTaskLogs(taskName: string, limit?: number): Promise<any[]>`

### TaskExecutor

Low-level task execution class.

```typescript
const executor = await TaskExecutor.fromTaskDirectory('./my-task', 'dev');
const result = await executor.execute();
```

### TaskValidator

Validation utilities.

```typescript
const validator = new TaskValidator();
const result = await validator.validateTask('./my-task');
```

## CI/CD Integration

### Jenkins Pipeline

```groovy
pipeline {
    agent any

    stages {
        stage('Install Dependencies') {
            steps {
                sh 'npm install'
            }
        }

        stage('Validate SQL Tasks') {
            steps {
                script {
                    sh '''
                        node -e "
                            const { SnowflakeTaskSDK } = require('@autodesk/snowflake-task-sdk');
                            const sdk = new SnowflakeTaskSDK('${ENV}');
                            sdk.validateAllTasks('./sql-tasks').then(results => {
                                const failed = results.filter(r => !r.valid);
                                if (failed.length > 0) {
                                    console.error('Validation failed');
                                    process.exit(1);
                                }
                            });
                        "
                    '''
                }
            }
        }

        stage('Deploy Database') {
            steps {
                script {
                    sh 'node scripts/deploy-database.js'
                }
            }
        }
    }
}
```

### GitHub Actions

```yaml
name: Deploy Database
on:
  push:
    branches: [main]

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - uses: actions/setup-node@v3
        with:
          node-version: '18'

      - run: npm install

      - name: Validate SQL Tasks
        run: |
          node -e "
            const { SnowflakeTaskSDK } = require('@autodesk/snowflake-task-sdk');
            (async () => {
              const sdk = new SnowflakeTaskSDK('${{ github.ref == 'refs/heads/main' && 'prod' || 'dev' }}');
              const results = await sdk.validateAllTasks('./sql-tasks');
              const failed = results.filter(r => !r.valid);
              if (failed.length > 0) process.exit(1);
            })();
          "

      - name: Deploy Database
        env:
          SNOWFLAKE_USER: ${{ secrets.SNOWFLAKE_USER }}
          SNOWFLAKE_PASSWORD: ${{ secrets.SNOWFLAKE_PASSWORD }}
          SNOWFLAKE_ACCOUNT: ${{ secrets.SNOWFLAKE_ACCOUNT }}
        run: node scripts/deploy-database.js
```

## Migration from Python Framework

The SDK maintains compatibility with your existing Python-based task structure:

1. **Task Structure**: Same `task.json` format and SQL file organization
2. **Validation Rules**: Same validation requirements (rollback.sql, verify.sql required)
3. **Execution Logic**: Same smart error handling and logging
4. **Monitoring**: Same execution logging table structure

### Migration Steps

1. Install the SDK in your Node.js API
2. Copy your existing task directories to your API repo
3. Replace Python execution calls with SDK method calls
4. Update your CI/CD pipeline to use Node.js instead of Python
5. Test thoroughly in dev environment before production deployment

## License

MIT
