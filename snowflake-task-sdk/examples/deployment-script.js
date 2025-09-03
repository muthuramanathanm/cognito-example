#!/usr/bin/env node

/**
 * Deployment script example for CI/CD pipelines
 * This script can be called from Jenkins, GitHub Actions, or any CI/CD system
 */

const path = require("path");
const { SnowflakeTaskSDK } = require("@autodesk/snowflake-task-sdk");

async function main() {
  const environment = process.env.NODE_ENV || "dev";
  const tasksDir = process.argv[2] || "./sql-tasks";
  const specificTask = process.argv[3]; // Optional: deploy specific task only

  console.log(`🚀 Starting database deployment`);
  console.log(`   Environment: ${environment}`);
  console.log(`   Tasks directory: ${tasksDir}`);
  if (specificTask) {
    console.log(`   Specific task: ${specificTask}`);
  }

  const sdk = new SnowflakeTaskSDK(environment);

  try {
    // Test connection first
    console.log("\n📡 Testing Snowflake connection...");
    const connected = await sdk.testConnection();
    if (!connected) {
      throw new Error("Failed to connect to Snowflake");
    }
    console.log("✅ Connection successful");

    if (specificTask) {
      // Deploy single task
      await deploySingleTask(sdk, path.join(tasksDir, specificTask));
    } else {
      // Deploy all tasks
      await deployAllTasks(sdk, tasksDir);
    }

    console.log("\n🎉 Database deployment completed successfully!");
    process.exit(0);
  } catch (error) {
    console.error("\n❌ Database deployment failed:", error.message);
    process.exit(1);
  }
}

async function deploySingleTask(sdk, taskDir) {
  const taskName = path.basename(taskDir);
  console.log(`\n🔧 Deploying single task: ${taskName}`);

  // Validate
  console.log("   📋 Validating...");
  const validation = await sdk.validateTask(taskDir);
  if (!validation.valid) {
    console.error("   ❌ Validation failed:");
    validation.errors.forEach((error) => console.error(`      ${error}`));
    throw new Error("Task validation failed");
  }
  console.log("   ✅ Validation passed");

  // Execute
  console.log("   🚀 Executing...");
  const result = await sdk.executeTaskFromDirectory(taskDir);

  if (!result.success) {
    console.log("   🔄 Execution failed, rolling back...");
    const rollbackResult = await sdk.rollbackTask(taskDir);

    throw new Error(
      `Task execution failed: ${result.error} (Rollback ${
        rollbackResult.success ? "successful" : "failed"
      })`
    );
  }

  console.log(`   ✅ Executed successfully (${result.duration}ms)`);

  // Verify
  console.log("   🔍 Verifying...");
  const verifyResult = await sdk.verifyTask(taskDir);
  if (verifyResult.success) {
    console.log("   ✅ Verification passed");
  } else {
    console.log("   ⚠️  Verification failed (task still succeeded)");
  }
}

async function deployAllTasks(sdk, tasksDir) {
  console.log(`\n🔧 Deploying all tasks from: ${tasksDir}`);

  // Step 1: Validate all tasks first
  console.log("\n📋 Validating all tasks...");
  const validationResults = await sdk.validateAllTasks(tasksDir);
  const failedValidations = validationResults.filter((r) => !r.valid);

  if (failedValidations.length > 0) {
    console.error("❌ Some tasks failed validation:");
    failedValidations.forEach((result) => {
      console.error(`   ${result.taskName}:`);
      result.errors.forEach((error) => console.error(`      ${error}`));
    });
    throw new Error("Task validation failed");
  }

  console.log("✅ All tasks validated successfully");

  // Step 2: Get list of valid tasks to deploy
  const validTasks = validationResults.filter((r) => r.valid);
  console.log(`\n🚀 Deploying ${validTasks.length} tasks...`);

  const deploymentResults = [];

  // Step 3: Deploy each task
  for (const taskResult of validTasks) {
    const taskDir = path.join(tasksDir, taskResult.taskName);

    try {
      console.log(`\n   📦 Deploying: ${taskResult.taskName}`);

      const result = await sdk.executeTaskFromDirectory(taskDir);

      if (!result.success) {
        console.log(`   🔄 Rolling back: ${taskResult.taskName}`);
        await sdk.rollbackTask(taskDir);
        throw new Error(`Task ${taskResult.taskName} failed: ${result.error}`);
      }

      console.log(
        `   ✅ ${taskResult.taskName} completed (${result.duration}ms)`
      );
      deploymentResults.push({
        task: taskResult.taskName,
        success: true,
        duration: result.duration,
      });

      // Optional verification
      const verifyResult = await sdk.verifyTask(taskDir);
      if (!verifyResult.success) {
        console.log(
          `   ⚠️  ${taskResult.taskName} verification failed (non-blocking)`
        );
      }
    } catch (error) {
      deploymentResults.push({
        task: taskResult.taskName,
        success: false,
        error: error.message,
      });
      throw error; // Stop deployment on first failure
    }
  }

  // Step 4: Summary
  console.log("\n📊 Deployment Summary:");
  deploymentResults.forEach((result) => {
    if (result.success) {
      console.log(`   ✅ ${result.task} (${result.duration}ms)`);
    } else {
      console.log(`   ❌ ${result.task}: ${result.error}`);
    }
  });
}

// Handle CLI arguments and help
if (process.argv.includes("--help") || process.argv.includes("-h")) {
  console.log(`
Usage: node deployment-script.js [tasks-directory] [specific-task]

Examples:
  node deployment-script.js                           # Deploy all tasks from ./sql-tasks
  node deployment-script.js ./my-tasks               # Deploy all tasks from ./my-tasks
  node deployment-script.js ./sql-tasks add-columns # Deploy only the 'add-columns' task

Environment Variables:
  NODE_ENV                - Environment (dev, stg, prod)
  SNOWFLAKE_USER         - Snowflake username
  SNOWFLAKE_PASSWORD     - Snowflake password
  SNOWFLAKE_ACCOUNT      - Snowflake account identifier
  LOG_LEVEL              - Log level (debug, info, warn, error)
`);
  process.exit(0);
}

// Run the deployment
if (require.main === module) {
  main();
}

module.exports = { main, deploySingleTask, deployAllTasks };
