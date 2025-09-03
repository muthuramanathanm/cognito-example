import * as fs from "fs/promises";
import * as path from "path";
import winston from "winston";
import { SnowflakeExecutor } from "./snowflake-executor";
import { TaskExecutor } from "./task-executor";
import { TaskValidator } from "./task-validator";
import {
  AWSConfig,
  ExecutionResult,
  TaskConfig,
  ValidationResult,
} from "./types";

export class SnowflakeTaskSDK {
  private environment: string;
  private awsConfig?: AWSConfig;
  private logger: winston.Logger;

  constructor(environment: string = "dev", awsConfig?: AWSConfig) {
    this.environment = environment;
    this.awsConfig = awsConfig;

    this.logger = winston.createLogger({
      level: process.env.LOG_LEVEL || "info",
      format: winston.format.combine(
        winston.format.timestamp(),
        winston.format.printf(({ timestamp, level, message }) => {
          return `${timestamp} - ${level.toUpperCase()} - [SDK] ${message}`;
        })
      ),
      transports: [new winston.transports.Console()],
    });
  }

  /**
   * Execute a task from a directory containing task.json and sql files
   */
  async executeTaskFromDirectory(taskDir: string): Promise<ExecutionResult> {
    this.logger.info(`Executing task from directory: ${taskDir}`);

    try {
      const executor = await TaskExecutor.fromTaskDirectory(
        taskDir,
        this.environment,
        this.awsConfig
      );
      return await executor.execute(taskDir);
    } catch (error) {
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
  async executeTask(
    taskName: string,
    config: TaskConfig,
    sqlFiles: Map<string, string>
  ): Promise<ExecutionResult> {
    this.logger.info(`Executing task: ${taskName}`);

    try {
      const executor = await TaskExecutor.fromConfig(
        taskName,
        config,
        this.environment,
        this.awsConfig
      );

      // For inline execution, we'll pass the SQL content directly
      // This would need modification of the executor to accept in-memory SQL content
      return await executor.execute();
    } catch (error) {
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
  async rollbackTask(taskDir: string): Promise<ExecutionResult> {
    this.logger.info(`Rolling back task from directory: ${taskDir}`);

    try {
      const executor = await TaskExecutor.fromTaskDirectory(
        taskDir,
        this.environment,
        this.awsConfig
      );
      return await executor.executeRollback(taskDir);
    } catch (error) {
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
  async verifyTask(taskDir: string): Promise<ExecutionResult> {
    this.logger.info(`Verifying task from directory: ${taskDir}`);

    try {
      const executor = await TaskExecutor.fromTaskDirectory(
        taskDir,
        this.environment,
        this.awsConfig
      );
      return await executor.verify(taskDir);
    } catch (error) {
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
  async validateTask(taskDir: string): Promise<ValidationResult> {
    this.logger.info(`Validating task: ${taskDir}`);

    const validator = new TaskValidator();
    return await validator.validateTask(taskDir);
  }

  /**
   * Validate all tasks in a directory
   */
  async validateAllTasks(tasksDir: string): Promise<ValidationResult[]> {
    this.logger.info(`Validating all tasks in: ${tasksDir}`);

    const validator = new TaskValidator();
    return await validator.validateMultipleTasks(tasksDir);
  }

  /**
   * Execute raw SQL with error handling
   */
  async executeSql(
    sql: string,
    description?: string,
    ignoreErrors?: string[]
  ): Promise<any> {
    const executor = new SnowflakeExecutor(this.environment, this.awsConfig);

    try {
      await executor.connect();
      const result = await executor.executeSql(sql, description, ignoreErrors);
      await executor.close();
      return result;
    } catch (error) {
      await executor.close();
      throw error;
    }
  }

  /**
   * Test Snowflake connection
   */
  async testConnection(): Promise<boolean> {
    const executor = new SnowflakeExecutor(this.environment, this.awsConfig);

    try {
      const connected = await executor.connect();
      await executor.close();
      return connected;
    } catch (error) {
      this.logger.error(`Connection test failed: ${error}`);
      await executor.close();
      return false;
    }
  }

  /**
   * Get execution logs for a task
   */
  async getTaskLogs(taskName: string, limit: number = 5): Promise<any[]> {
    const executor = new SnowflakeExecutor(this.environment, this.awsConfig);

    try {
      await executor.connect();
      const logs = await executor.getTaskLogs(taskName, limit);
      await executor.close();
      return logs;
    } catch (error) {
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
  async discoverTasks(tasksDir: string): Promise<string[]> {
    try {
      const entries = await fs.readdir(tasksDir, { withFileTypes: true });
      const tasks: string[] = [];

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
          } catch {
            try {
              // Check if it has sql/main.sql (simplified mode)
              await fs.access(mainSqlPath);
              tasks.push(taskPath);
            } catch {
              // Skip directories without task.json or sql/main.sql
            }
          }
        }
      }

      return tasks.sort();
    } catch (error) {
      this.logger.error(`Failed to discover tasks: ${error}`);
      return [];
    }
  }

  static createTaskConfig(options: {
    description: string;
    owner: string;
    contact: string;
    database?: string;
    schema?: string;
    sqlFiles: {
      type: "ddl" | "dml" | "procedure" | "mixed";
      name: string;
      file: string;
    }[];
    executable?: boolean;
    environments?: string[];
    monitoring?: boolean;
  }): TaskConfig {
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
