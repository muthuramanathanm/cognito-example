"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || function (mod) {
    if (mod && mod.__esModule) return mod;
    var result = {};
    if (mod != null) for (var k in mod) if (k !== "default" && Object.prototype.hasOwnProperty.call(mod, k)) __createBinding(result, mod, k);
    __setModuleDefault(result, mod);
    return result;
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.SnowflakeTaskSDK = void 0;
const fs = __importStar(require("fs/promises"));
const path = __importStar(require("path"));
const winston_1 = __importDefault(require("winston"));
const snowflake_executor_1 = require("./snowflake-executor");
const task_executor_1 = require("./task-executor");
const task_validator_1 = require("./task-validator");
class SnowflakeTaskSDK {
    constructor(environment = "dev", awsConfig) {
        this.environment = environment;
        this.awsConfig = awsConfig;
        this.logger = winston_1.default.createLogger({
            level: process.env.LOG_LEVEL || "info",
            format: winston_1.default.format.combine(winston_1.default.format.timestamp(), winston_1.default.format.printf(({ timestamp, level, message }) => {
                return `${timestamp} - ${level.toUpperCase()} - [SDK] ${message}`;
            })),
            transports: [new winston_1.default.transports.Console()],
        });
    }
    /**
     * Execute a task from a directory containing task.json and sql files
     */
    async executeTaskFromDirectory(taskDir) {
        this.logger.info(`Executing task from directory: ${taskDir}`);
        try {
            const executor = await task_executor_1.TaskExecutor.fromTaskDirectory(taskDir, this.environment, this.awsConfig);
            return await executor.execute(taskDir);
        }
        catch (error) {
            this.logger.error(`Failed to execute task from directory: ${error}`);
            return {
                success: false,
                duration: 0,
                error: error instanceof Error ? error.message : String(error),
                logs: [],
            };
        }
    }
    /**
     * Execute a task from a configuration object and SQL content
     */
    async executeTask(taskName, config, sqlFiles) {
        this.logger.info(`Executing task: ${taskName}`);
        try {
            const executor = await task_executor_1.TaskExecutor.fromConfig(taskName, config, this.environment, this.awsConfig);
            // For inline execution, we'll pass the SQL content directly
            // This would need modification of the executor to accept in-memory SQL content
            return await executor.execute();
        }
        catch (error) {
            this.logger.error(`Failed to execute task: ${error}`);
            return {
                success: false,
                duration: 0,
                error: error instanceof Error ? error.message : String(error),
                logs: [],
            };
        }
    }
    /**
     * Execute rollback for a task
     */
    async rollbackTask(taskDir) {
        this.logger.info(`Rolling back task from directory: ${taskDir}`);
        try {
            const executor = await task_executor_1.TaskExecutor.fromTaskDirectory(taskDir, this.environment, this.awsConfig);
            return await executor.executeRollback(taskDir);
        }
        catch (error) {
            this.logger.error(`Failed to rollback task: ${error}`);
            return {
                success: false,
                duration: 0,
                error: error instanceof Error ? error.message : String(error),
                logs: [],
            };
        }
    }
    /**
     * Verify a task deployment
     */
    async verifyTask(taskDir) {
        this.logger.info(`Verifying task from directory: ${taskDir}`);
        try {
            const executor = await task_executor_1.TaskExecutor.fromTaskDirectory(taskDir, this.environment, this.awsConfig);
            return await executor.verify(taskDir);
        }
        catch (error) {
            this.logger.error(`Failed to verify task: ${error}`);
            return {
                success: false,
                duration: 0,
                error: error instanceof Error ? error.message : String(error),
                logs: [],
            };
        }
    }
    /**
     * Validate a single task directory
     */
    async validateTask(taskDir) {
        this.logger.info(`Validating task: ${taskDir}`);
        const validator = new task_validator_1.TaskValidator();
        return await validator.validateTask(taskDir);
    }
    /**
     * Validate all tasks in a directory
     */
    async validateAllTasks(tasksDir) {
        this.logger.info(`Validating all tasks in: ${tasksDir}`);
        const validator = new task_validator_1.TaskValidator();
        return await validator.validateMultipleTasks(tasksDir);
    }
    /**
     * Execute raw SQL with error handling
     */
    async executeSql(sql, description, ignoreErrors) {
        const executor = new snowflake_executor_1.SnowflakeExecutor(this.environment, this.awsConfig);
        try {
            await executor.connect();
            const result = await executor.executeSql(sql, description, ignoreErrors);
            await executor.close();
            return result;
        }
        catch (error) {
            await executor.close();
            throw error;
        }
    }
    /**
     * Test Snowflake connection
     */
    async testConnection() {
        const executor = new snowflake_executor_1.SnowflakeExecutor(this.environment, this.awsConfig);
        try {
            const connected = await executor.connect();
            await executor.close();
            return connected;
        }
        catch (error) {
            this.logger.error(`Connection test failed: ${error}`);
            await executor.close();
            return false;
        }
    }
    /**
     * Get execution logs for a task
     */
    async getTaskLogs(taskName, limit = 5) {
        const executor = new snowflake_executor_1.SnowflakeExecutor(this.environment, this.awsConfig);
        try {
            await executor.connect();
            const logs = await executor.getTaskLogs(taskName, limit);
            await executor.close();
            return logs;
        }
        catch (error) {
            this.logger.error(`Failed to get task logs: ${error}`);
            await executor.close();
            return [];
        }
    }
    /**
     * Create a simple task configuration
     */
    /**
     * Discover all task directories in a given directory
     * Now supports both task.json mode and simple SQL-only mode
     */
    async discoverTasks(tasksDir) {
        try {
            const entries = await fs.readdir(tasksDir, { withFileTypes: true });
            const tasks = [];
            for (const entry of entries) {
                if (entry.isDirectory()) {
                    const taskPath = path.join(tasksDir, entry.name);
                    const taskConfigPath = path.join(taskPath, "task.json");
                    const sqlDir = path.join(taskPath, "sql");
                    const mainSqlPath = path.join(sqlDir, "main.sql");
                    try {
                        // Check if it has task.json (original mode)
                        await fs.access(taskConfigPath);
                        tasks.push(taskPath);
                    }
                    catch {
                        try {
                            // Check if it has sql/main.sql (simplified mode)
                            await fs.access(mainSqlPath);
                            tasks.push(taskPath);
                        }
                        catch {
                            // Skip directories without task.json or sql/main.sql
                        }
                    }
                }
            }
            return tasks.sort();
        }
        catch (error) {
            this.logger.error(`Failed to discover tasks: ${error}`);
            return [];
        }
    }
    static createTaskConfig(options) {
        return {
            description: options.description,
            owner: options.owner,
            contact: options.contact,
            executable: options.executable ?? true,
            schedule: "manual",
            environments: options.environments ?? ["dev"],
            dependencies: [],
            snowflake: {
                database: options.database ?? "ADP_WORKSPACES",
                schema: options.schema ?? "PARTNER_WEB_SERVICES_PRIVATE",
                objects: options.sqlFiles.map((sqlFile) => ({
                    type: sqlFile.type,
                    name: sqlFile.name,
                    sql_file: sqlFile.file,
                })),
            },
            monitoring: {
                enabled: options.monitoring ?? true,
                alerts: {
                    on_failure: true,
                    on_success: false,
                },
            },
            tags: ["automated", "api-generated"],
        };
    }
}
exports.SnowflakeTaskSDK = SnowflakeTaskSDK;
//# sourceMappingURL=snowflake-task-sdk.js.map