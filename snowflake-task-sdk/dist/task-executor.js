"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.TaskExecutor = void 0;
const promises_1 = __importDefault(require("fs/promises"));
const path_1 = __importDefault(require("path"));
const winston_1 = __importDefault(require("winston"));
const snowflake_executor_1 = require("./snowflake-executor");
class TaskExecutor {
    constructor(taskName, taskConfig, environment = "dev", awsConfig) {
        this.taskName = taskName;
        this.config = taskConfig;
        this.executor = new snowflake_executor_1.SnowflakeExecutor(environment, awsConfig);
        this.logger = winston_1.default.createLogger({
            level: "info",
            format: winston_1.default.format.combine(winston_1.default.format.timestamp(), winston_1.default.format.printf(({ timestamp, level, message }) => {
                return `${timestamp} - ${level.toUpperCase()} - [${taskName}] ${message}`;
            })),
            transports: [new winston_1.default.transports.Console()],
        });
    }
    async execute(taskDir) {
        const startTime = Date.now();
        const result = {
            success: false,
            duration: 0,
            logs: [],
        };
        try {
            this.logger.info(`🚀 Starting execution for: ${this.taskName}`);
            // Connect to Snowflake
            const connected = await this.executor.connect();
            if (!connected) {
                throw new Error("Failed to connect to Snowflake");
            }
            // Execute all SQL objects defined in config
            for (const obj of this.config.snowflake.objects) {
                const objResult = await this.executeSqlObject(obj, taskDir);
                if (!objResult) {
                    throw new Error(`Failed to execute ${obj.name}`);
                }
            }
            // Execute main procedure if it exists
            const mainProcedure = this.getMainProcedure();
            if (mainProcedure) {
                this.logger.info(`Executing main procedure: ${mainProcedure.name}`);
                const procResult = await this.executor.executeProcedure(mainProcedure.name);
                this.logger.info(`Procedure result: ${JSON.stringify(procResult)}`);
            }
            result.success = true;
            this.logger.info(`✅ Task ${this.taskName} completed successfully`);
        }
        catch (error) {
            result.success = false;
            result.error = error instanceof Error ? error.message : String(error);
            this.logger.error(`❌ Task ${this.taskName} failed: ${result.error}`);
        }
        finally {
            // Close connection
            await this.executor.close();
            result.duration = Date.now() - startTime;
            // Log to Snowflake execution table
            await this.logExecution(result);
        }
        return result;
    }
    async executeRollback(taskDir) {
        const startTime = Date.now();
        const result = {
            success: false,
            duration: 0,
            logs: [],
        };
        try {
            this.logger.info(`🔄 Starting rollback for: ${this.taskName}`);
            // Connect to Snowflake
            const connected = await this.executor.connect();
            if (!connected) {
                throw new Error("Failed to connect to Snowflake");
            }
            // Execute rollback.sql
            const rollbackSql = await this.loadSqlFile("rollback.sql", taskDir);
            if (rollbackSql) {
                await this.executor.executeStatements(rollbackSql);
            }
            result.success = true;
            this.logger.info(`✅ Rollback for ${this.taskName} completed successfully`);
        }
        catch (error) {
            result.success = false;
            result.error = error instanceof Error ? error.message : String(error);
            this.logger.error(`❌ Rollback for ${this.taskName} failed: ${result.error}`);
        }
        finally {
            await this.executor.close();
            result.duration = Date.now() - startTime;
        }
        return result;
    }
    async verify(taskDir) {
        const startTime = Date.now();
        const result = {
            success: false,
            duration: 0,
            logs: [],
        };
        try {
            this.logger.info(`✅ Starting verification for: ${this.taskName}`);
            // Connect to Snowflake
            const connected = await this.executor.connect();
            if (!connected) {
                throw new Error("Failed to connect to Snowflake");
            }
            // Execute verify.sql
            const verifySql = await this.loadSqlFile("verify.sql", taskDir);
            if (verifySql) {
                const verifyResult = await this.executor.executeStatements(verifySql);
                this.logger.info(`Verification result: ${JSON.stringify(verifyResult)}`);
            }
            result.success = true;
            this.logger.info(`✅ Verification for ${this.taskName} completed successfully`);
        }
        catch (error) {
            result.success = false;
            result.error = error instanceof Error ? error.message : String(error);
            this.logger.error(`❌ Verification for ${this.taskName} failed: ${result.error}`);
        }
        finally {
            await this.executor.close();
            result.duration = Date.now() - startTime;
        }
        return result;
    }
    async executeSqlObject(obj, taskDir) {
        try {
            const sqlContent = await this.loadSqlFile(obj.sql_file, taskDir);
            if (!sqlContent) {
                this.logger.warn(`Empty or missing SQL file: ${obj.sql_file}`);
                return true;
            }
            this.logger.info(`Executing ${obj.type.toUpperCase()}: ${obj.name}`);
            // Handle different SQL types
            switch (obj.type) {
                case "procedure":
                    // For stored procedures, execute the CREATE/REPLACE statement
                    await this.executor.executeStatements(sqlContent);
                    break;
                case "ddl":
                case "dml":
                case "mixed":
                    // For DDL/DML/Mixed, execute all statements
                    await this.executor.executeStatements(sqlContent);
                    break;
                default:
                    // Generic SQL execution
                    await this.executor.executeStatements(sqlContent);
            }
            this.logger.info(`✅ Successfully executed ${obj.type.toUpperCase()}: ${obj.name}`);
            return true;
        }
        catch (error) {
            this.logger.error(`❌ Failed to execute ${obj.name}: ${error}`);
            return false;
        }
    }
    async loadSqlFile(filename, taskDir) {
        let sqlPath;
        if (taskDir) {
            sqlPath = path_1.default.join(taskDir, "sql", filename);
        }
        else {
            // Assume we're running from the task directory or can find it
            sqlPath = path_1.default.join(process.cwd(), "sql", filename);
        }
        try {
            const content = await promises_1.default.readFile(sqlPath, "utf8");
            return content.trim();
        }
        catch (error) {
            this.logger.error(`Failed to load SQL file ${filename}: ${error}`);
            return null;
        }
    }
    getMainProcedure() {
        return (this.config.snowflake.objects.find((obj) => obj.type === "procedure") ||
            null);
    }
    async logExecution(result) {
        try {
            await this.executor.logTaskExecution({
                taskName: this.taskName,
                executionStart: new Date(Date.now() - result.duration),
                executionEnd: new Date(),
                status: result.success ? "success" : "failed",
                message: result.error || "Task executed successfully",
                environment: process.env.NODE_ENV || "dev",
            });
        }
        catch (error) {
            this.logger.error(`Failed to log execution: ${error}`);
        }
    }
    // Static factory methods for convenient usage
    static async fromTaskDirectory(taskDir, environment = "dev", awsConfig) {
        const taskName = path_1.default.basename(taskDir);
        const configPath = path_1.default.join(taskDir, "task.json");
        try {
            const configContent = await promises_1.default.readFile(configPath, "utf8");
            const config = JSON.parse(configContent);
            return new TaskExecutor(taskName, config, environment, awsConfig);
        }
        catch (error) {
            throw new Error(`Failed to load task from directory ${taskDir}: ${error}`);
        }
    }
    static async fromConfig(taskName, config, environment = "dev", awsConfig) {
        return new TaskExecutor(taskName, config, environment, awsConfig);
    }
}
exports.TaskExecutor = TaskExecutor;
//# sourceMappingURL=task-executor.js.map