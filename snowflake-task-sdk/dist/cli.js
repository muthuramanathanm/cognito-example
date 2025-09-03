#!/usr/bin/env node
"use strict";
/**
 * Simple CLI interface for Snowflake Task SDK
 */
Object.defineProperty(exports, "__esModule", { value: true });
const snowflake_task_sdk_1 = require("./snowflake-task-sdk");
async function main() {
    const command = process.argv[2];
    const environment = process.env.NODE_ENV || "dev";
    if (command === "--help" || command === "-h" || !command) {
        console.log(`
Snowflake Task SDK CLI

Usage: snowflake-task-sdk <command> [options]

Commands:
  deploy [tasks-dir]    Deploy SQL tasks (default: ./sql-tasks)
  validate [tasks-dir]  Validate SQL tasks only

Environment Variables:
  NODE_ENV                  Environment (dev/stg/prod)
  SNOWFLAKE_USER           Snowflake username
  SNOWFLAKE_PASSWORD       Snowflake password
  SNOWFLAKE_ACCOUNT        Snowflake account
  SNOWFLAKE_DATABASE       Database name
  SNOWFLAKE_SCHEMA         Schema name
  SNOWFLAKE_WAREHOUSE      Warehouse name
  ENABLE_SQL_DEPLOY        Set to 'true' to enable deployment

Examples:
  snowflake-task-sdk deploy
  snowflake-task-sdk validate ./sql-tasks
`);
        process.exit(0);
    }
    // Check if SQL deployment is enabled
    if (command === "deploy" && process.env.ENABLE_SQL_DEPLOY !== "true") {
        console.log("ℹ️  SQL deployment disabled. Set ENABLE_SQL_DEPLOY=true to enable.");
        process.exit(0);
    }
    const tasksDir = process.argv[3] || "./sql-tasks";
    const sdk = new snowflake_task_sdk_1.SnowflakeTaskSDK(environment);
    try {
        console.log(`🚀 Snowflake Task SDK - ${command} - Environment: ${environment}`);
        // Test connection for deploy command
        if (command === "deploy") {
            console.log("📡 Testing Snowflake connection...");
            const connected = await sdk.testConnection();
            if (!connected) {
                throw new Error("Failed to connect to Snowflake");
            }
            console.log("✅ Connected to Snowflake");
        }
        // Discover tasks
        console.log("🔍 Discovering SQL tasks...");
        const tasks = await sdk.discoverTasks(tasksDir);
        if (tasks.length === 0) {
            console.log("ℹ️  No SQL tasks found");
            process.exit(0);
        }
        console.log(`Found ${tasks.length} task(s)`);
        // Process tasks
        for (const taskPath of tasks) {
            const taskName = taskPath.split("/").pop();
            console.log(`\\n📋 Processing task: ${taskName}`);
            // Validate
            const validation = await sdk.validateTask(taskPath);
            if (!validation.valid) {
                console.error(`❌ Task ${taskName} validation failed:`);
                validation.errors.forEach((error) => console.error(`   - ${error}`));
                throw new Error(`Task validation failed: ${taskName}`);
            }
            console.log("✅ Task validation passed");
            // Execute if deploy command
            if (command === "deploy") {
                const result = await sdk.executeTaskFromDirectory(taskPath);
                if (result.success) {
                    console.log(`✅ Task ${taskName} executed successfully`);
                }
                else {
                    throw new Error(`Task execution failed: ${taskName} - ${result.error}`);
                }
            }
        }
        if (command === "deploy") {
            console.log("\\n🎉 All SQL tasks completed successfully");
        }
        else {
            console.log("\\n✅ All tasks validated successfully");
        }
    }
    catch (error) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        console.error(`\\n💥 ${command} failed: ${errorMessage}`);
        process.exit(1);
    }
}
main().catch((error) => {
    console.error("Unhandled error:", error);
    process.exit(1);
});
//# sourceMappingURL=cli.js.map