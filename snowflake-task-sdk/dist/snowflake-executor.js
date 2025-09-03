"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.SnowflakeExecutor = void 0;
const aws_sdk_1 = __importDefault(require("aws-sdk"));
const snowflake_sdk_1 = __importDefault(require("snowflake-sdk"));
const winston_1 = __importDefault(require("winston"));
class SnowflakeExecutor {
    constructor(environment = "dev", awsConfig) {
        this.connection = null;
        this.environment = environment;
        this.logger = winston_1.default.createLogger({
            level: "info",
            format: winston_1.default.format.combine(winston_1.default.format.timestamp(), winston_1.default.format.printf(({ timestamp, level, message }) => {
                return `${timestamp} - ${level.toUpperCase()} - ${message}`;
            })),
            transports: [new winston_1.default.transports.Console()],
        });
        this.credentials = this.loadCredentials(awsConfig);
    }
    loadCredentials(awsConfig) {
        this.logger.info(`Loading credentials for environment: ${this.environment}`);
        // Try AWS SSM/Secrets Manager first if configured
        if (awsConfig?.useSSM || awsConfig?.useSecretsManager) {
            try {
                return this.loadCredentialsFromAWS(awsConfig);
            }
            catch (error) {
                this.logger.warn(`Failed to load credentials from AWS: ${error}`);
                this.logger.info("Falling back to environment variables");
            }
        }
        // Fallback to environment variables
        return this.loadCredentialsFromEnv();
    }
    loadCredentialsFromAWS(awsConfig) {
        // AWS SSM Parameter Store implementation
        if (awsConfig.useSSM) {
            const ssm = new aws_sdk_1.default.SSM({ region: awsConfig.region || "us-east-1" });
            const prefix = awsConfig.ssmParameterPrefix || `/snowflake/${this.environment}`;
            // This would be implemented to fetch from SSM
            // For now, throwing to force fallback
            throw new Error("AWS SSM implementation required");
        }
        // AWS Secrets Manager implementation
        if (awsConfig.useSecretsManager) {
            const secretsManager = new aws_sdk_1.default.SecretsManager({
                region: awsConfig.region || "us-east-1",
            });
            // Implementation would go here
            throw new Error("AWS Secrets Manager implementation required");
        }
        throw new Error("No valid AWS configuration provided");
    }
    loadCredentialsFromEnv() {
        const requiredFields = [
            "SNOWFLAKE_USER",
            "SNOWFLAKE_PASSWORD",
            "SNOWFLAKE_ACCOUNT",
        ];
        const missing = requiredFields.filter((field) => !process.env[field]);
        if (missing.length > 0) {
            throw new Error(`Missing required environment variables: ${missing.join(", ")}`);
        }
        return {
            user: process.env.SNOWFLAKE_USER,
            password: process.env.SNOWFLAKE_PASSWORD,
            account: process.env.SNOWFLAKE_ACCOUNT,
            role: process.env.SNOWFLAKE_ROLE || "ADP_PARTNER_WEB_SERVICES_SYSADMIN_GROUP",
            database: process.env.SNOWFLAKE_DATABASE || "ADP_WORKSPACES",
            schema: process.env.SNOWFLAKE_SCHEMA || "PARTNER_WEB_SERVICES_PRIVATE",
            warehouse: process.env.SNOWFLAKE_WAREHOUSE || "",
        };
    }
    async connect() {
        try {
            this.logger.info(`Connecting to Snowflake - Environment: ${this.environment}`);
            this.connection = snowflake_sdk_1.default.createConnection({
                account: this.credentials.account,
                username: this.credentials.user,
                password: this.credentials.password,
                role: this.credentials.role,
                database: this.credentials.database,
                schema: this.credentials.schema,
                warehouse: this.credentials.warehouse,
            });
            return new Promise((resolve, reject) => {
                this.connection.connect((err, conn) => {
                    if (err) {
                        this.logger.error(`❌ Failed to connect to Snowflake: ${err.message}`);
                        reject(err);
                    }
                    else {
                        this.logger.info("✅ Connected to Snowflake successfully");
                        resolve(true);
                    }
                });
            });
        }
        catch (error) {
            this.logger.error(`❌ Failed to connect to Snowflake: ${error}`);
            return false;
        }
    }
    async executeSql(sql, description = "SQL query", ignoreErrors = []) {
        if (!this.connection) {
            throw new Error("No active Snowflake connection");
        }
        const defaultIgnoreErrors = [
            "already exists",
            "does not exist",
            "Column 'BASE_SUBSCRIPTION_ID__C' already exists",
            "SQL compilation error: Object",
            "already exists in table",
        ];
        const allIgnoreErrors = [...defaultIgnoreErrors, ...ignoreErrors];
        return new Promise((resolve, reject) => {
            this.logger.info(`Executing ${description}...`);
            this.connection.execute({
                sqlText: sql,
                complete: (err, stmt, rows) => {
                    if (err) {
                        const errorMessage = err.message.toLowerCase();
                        const shouldIgnore = allIgnoreErrors.some((pattern) => errorMessage.includes(pattern.toLowerCase()));
                        if (shouldIgnore) {
                            this.logger.warn(`⚠️ Ignoring expected error in ${description}: ${err.message}`);
                            this.logger.info(`✅ Continuing pipeline (error ignored)`);
                            resolve("ignored_error");
                        }
                        else {
                            this.logger.error(`❌ Critical error executing ${description}: ${err.message}`);
                            reject(err);
                        }
                    }
                    else {
                        this.logger.info(`✅ Successfully executed ${description}`);
                        resolve(rows);
                    }
                },
            });
        });
    }
    async executeProcedure(procedureName) {
        this.logger.info(`Executing stored procedure ${procedureName}...`);
        try {
            const result = await this.executeSql(`CALL ${procedureName}()`, `stored procedure ${procedureName}`);
            this.logger.info(`Procedure execution result: ${JSON.stringify(result)}`);
            return result;
        }
        catch (error) {
            this.logger.error(`Error executing stored procedure ${procedureName}: ${error}`);
            throw error;
        }
    }
    async executeStatements(sqlContent) {
        // Remove comments and split by semicolons
        const statements = sqlContent
            .split("\n")
            .filter((line) => {
            const trimmed = line.trim();
            return trimmed && !trimmed.startsWith("--");
        })
            .join(" ")
            .split(";")
            .map((stmt) => stmt.trim())
            .filter((stmt) => stmt);
        for (let i = 0; i < statements.length; i++) {
            this.logger.info(`Executing statement ${i + 1}/${statements.length}`);
            await this.executeSql(statements[i]);
        }
    }
    async logTaskExecution(log) {
        try {
            const insertSql = `
        INSERT INTO ADP_WORKSPACES.PARTNER_WEB_SERVICES_PRIVATE.TASK_EXECUTION_LOG
        (task_name, execution_start, execution_end, status, message, rows_affected, environment)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `;
            await this.executeSql(insertSql, "task execution logging");
            this.logger.info(`Logged execution: ${log.taskName} - ${log.status}`);
        }
        catch (error) {
            this.logger.error(`Error logging task execution: ${error}`);
        }
    }
    async getTaskLogs(taskName, limit = 5) {
        try {
            const query = `
        SELECT
          task_name,
          execution_start,
          execution_end,
          status,
          message,
          rows_affected,
          environment
        FROM ADP_WORKSPACES.PARTNER_WEB_SERVICES_PRIVATE.TASK_EXECUTION_LOG
        WHERE task_name = ?
        ORDER BY execution_start DESC
        LIMIT ${limit}
      `;
            const result = await this.executeSql(query, `get logs for ${taskName}`);
            return result || [];
        }
        catch (error) {
            this.logger.error(`Error getting task logs: ${error}`);
            return [];
        }
    }
    async close() {
        if (this.connection) {
            return new Promise((resolve) => {
                this.connection.destroy((err) => {
                    if (err) {
                        this.logger.error(`Error closing connection: ${err.message}`);
                    }
                    else {
                        this.logger.info("✅ Snowflake connection closed");
                    }
                    this.connection = null;
                    resolve();
                });
            });
        }
    }
}
exports.SnowflakeExecutor = SnowflakeExecutor;
//# sourceMappingURL=snowflake-executor.js.map