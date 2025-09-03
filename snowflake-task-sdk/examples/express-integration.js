/**
 * Example Express.js API with Snowflake Task SDK integration
 * This shows how to integrate database migrations into your API deployment
 */

const express = require("express");
const path = require("path");
const { SnowflakeTaskSDK } = require("@autodesk/snowflake-task-sdk");

const app = express();
app.use(express.json());

// Initialize SDK with environment
const environment = process.env.NODE_ENV || "dev";
const sdk = new SnowflakeTaskSDK(environment);

// Health check endpoint
app.get("/health", async (req, res) => {
  try {
    const connected = await sdk.testConnection();
    res.json({
      status: "healthy",
      environment,
      snowflake_connected: connected,
    });
  } catch (error) {
    res.status(500).json({
      status: "unhealthy",
      error: error.message,
    });
  }
});

// Deploy database changes endpoint
app.post("/api/deploy/database", async (req, res) => {
  const { taskName, dryRun = false } = req.body;

  if (!taskName) {
    return res.status(400).json({ error: "taskName is required" });
  }

  const taskDir = path.join(__dirname, "..", "sql-tasks", taskName);

  try {
    // Step 1: Validate task
    console.log(`Validating task: ${taskName}`);
    const validation = await sdk.validateTask(taskDir);

    if (!validation.valid) {
      return res.status(400).json({
        error: "Task validation failed",
        details: validation.errors,
        warnings: validation.warnings,
      });
    }

    if (dryRun) {
      return res.json({
        message: "Dry run completed - task is valid",
        validation,
      });
    }

    // Step 2: Execute task
    console.log(`Executing task: ${taskName}`);
    const result = await sdk.executeTaskFromDirectory(taskDir);

    if (!result.success) {
      // Step 3: Rollback on failure
      console.log(`Task failed, executing rollback: ${taskName}`);
      const rollbackResult = await sdk.rollbackTask(taskDir);

      return res.status(500).json({
        error: "Task execution failed",
        details: result.error,
        duration: result.duration,
        rollback_success: rollbackResult.success,
      });
    }

    // Step 4: Verify deployment
    console.log(`Verifying task deployment: ${taskName}`);
    const verifyResult = await sdk.verifyTask(taskDir);

    res.json({
      success: true,
      message: "Database task completed successfully",
      duration: result.duration,
      verification_passed: verifyResult.success,
    });
  } catch (error) {
    console.error(`Database deployment error for ${taskName}:`, error);
    res.status(500).json({
      error: "Internal server error",
      message: error.message,
    });
  }
});

// Get task execution history
app.get("/api/tasks/:taskName/logs", async (req, res) => {
  const { taskName } = req.params;
  const limit = parseInt(req.query.limit) || 10;

  try {
    const logs = await sdk.getTaskLogs(taskName, limit);
    res.json({
      taskName,
      logs,
      count: logs.length,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Validate all tasks in the repository
app.get("/api/tasks/validate", async (req, res) => {
  try {
    const tasksDir = path.join(__dirname, "..", "sql-tasks");
    const results = await sdk.validateAllTasks(tasksDir);

    const summary = {
      total: results.length,
      passed: results.filter((r) => r.valid).length,
      failed: results.filter((r) => !r.valid).length,
      tasks: results,
    };

    res.json(summary);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Execute custom SQL (for debugging/maintenance)
app.post("/api/sql/execute", async (req, res) => {
  const { sql, description, ignoreErrors } = req.body;

  if (!sql) {
    return res.status(400).json({ error: "sql is required" });
  }

  try {
    const result = await sdk.executeSql(sql, description, ignoreErrors);
    res.json({
      success: true,
      result,
      description: description || "Custom SQL execution",
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`API server running on port ${PORT}`);
  console.log(`Environment: ${environment}`);
  console.log(`Health check: http://localhost:${PORT}/health`);
});

module.exports = app;
