"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.TaskValidator = void 0;
const promises_1 = __importDefault(require("fs/promises"));
const path_1 = __importDefault(require("path"));
const winston_1 = __importDefault(require("winston"));
class TaskValidator {
    constructor() {
        this.logger = winston_1.default.createLogger({
            level: "info",
            format: winston_1.default.format.combine(winston_1.default.format.timestamp(), winston_1.default.format.printf(({ timestamp, level, message }) => {
                return `${timestamp} - ${level.toUpperCase()} - ${message}`;
            })),
            transports: [new winston_1.default.transports.Console()],
        });
    }
    async validateTask(taskPath) {
        const taskName = path_1.default.basename(taskPath);
        const result = {
            valid: true,
            errors: [],
            warnings: [],
            taskName,
        };
        this.logger.info(`🔍 Validating task: ${taskName}`);
        try {
            // Check if task directory exists
            const stat = await promises_1.default.stat(taskPath);
            if (!stat.isDirectory()) {
                result.errors.push(`❌ Task path is not a directory: ${taskPath}`);
                result.valid = false;
                return result;
            }
            // Validate task.json
            await this.validateTaskConfig(taskPath, result);
            // Validate SQL files
            await this.validateSqlFiles(taskPath, result);
            // Validate scripts directory
            await this.validateScriptsDirectory(taskPath, result);
            // Final validation result
            result.valid = result.errors.length === 0;
            if (result.valid) {
                this.logger.info(`   ✅ VALIDATION PASSED`);
                if (result.warnings.length > 0) {
                    this.logger.warn(`   ⚠️  ${result.warnings.length} warnings (non-blocking)`);
                }
            }
            else {
                this.logger.error(`   ❌ VALIDATION FAILED: ${result.errors.length} issues found`);
            }
        }
        catch (error) {
            result.errors.push(`❌ Unexpected error during validation: ${error}`);
            result.valid = false;
        }
        return result;
    }
    async validateMultipleTasks(tasksDir) {
        const results = [];
        try {
            const entries = await promises_1.default.readdir(tasksDir, { withFileTypes: true });
            const taskDirs = entries
                .filter((entry) => entry.isDirectory())
                .map((entry) => entry.name);
            this.logger.info(`🔍 Validating ${taskDirs.length} tasks...`);
            this.logger.info("=".repeat(50));
            for (const taskDir of taskDirs) {
                const taskPath = path_1.default.join(tasksDir, taskDir);
                const result = await this.validateTask(taskPath);
                results.push(result);
            }
            // Print summary
            const passed = results.filter((r) => r.valid).length;
            const failed = results.length - passed;
            this.logger.info("=".repeat(50));
            this.logger.info(`📊 VALIDATION SUMMARY:`);
            this.logger.info(`   ✅ Passed: ${passed}`);
            this.logger.info(`   ❌ Failed: ${failed}`);
            this.logger.info(`   📊 Total:  ${results.length}`);
            if (failed > 0) {
                this.logger.error(`\n❌ FAILED TASKS:`);
                results
                    .filter((r) => !r.valid)
                    .forEach((r) => {
                    this.logger.error(`   - ${r.taskName}`);
                });
            }
            else {
                this.logger.info(`\n🎉 ALL TASKS VALIDATED SUCCESSFULLY!`);
            }
        }
        catch (error) {
            this.logger.error(`Error validating tasks directory: ${error}`);
        }
        return results;
    }
    async validateTaskConfig(taskPath, result) {
        const configPath = path_1.default.join(taskPath, "task.json");
        const sqlDir = path_1.default.join(taskPath, "sql");
        const mainSqlPath = path_1.default.join(sqlDir, "main.sql");
        try {
            await promises_1.default.access(configPath);
            const configContent = await promises_1.default.readFile(configPath, "utf8");
            const config = JSON.parse(configContent);
            // Validate required fields
            const requiredFields = ["description", "owner", "snowflake"];
            for (const field of requiredFields) {
                if (!config[field]) {
                    result.errors.push(`❌ Missing required field in task.json: ${field}`);
                }
            }
            // Validate snowflake configuration
            if (config.snowflake) {
                if (!config.snowflake.objects ||
                    config.snowflake.objects.length === 0) {
                    result.errors.push(`❌ No snowflake objects defined in task.json`);
                }
            }
            this.logger.info(`   ✅ task.json: Valid JSON with required fields`);
        }
        catch (error) {
            if (error instanceof Error &&
                "code" in error &&
                error.code === "ENOENT") {
                // Check if this is task.json-free mode (has sql/main.sql)
                try {
                    await promises_1.default.access(mainSqlPath);
                    this.logger.info(`   ✅ task.json-free mode: Using sql/main.sql`);
                    // Skip task.json validation in simple mode
                }
                catch {
                    result.errors.push(`❌ Missing task.json and sql/main.sql`);
                }
            }
            else if (error instanceof SyntaxError) {
                result.errors.push(`❌ task.json: Invalid JSON - ${error.message}`);
            }
            else {
                result.errors.push(`❌ Error reading task.json: ${error}`);
            }
        }
    }
    async validateSqlFiles(taskPath, result) {
        const sqlDir = path_1.default.join(taskPath, "sql");
        try {
            await promises_1.default.access(sqlDir);
            // Read task config to determine which SQL files to check
            const configPath = path_1.default.join(taskPath, "task.json");
            let sqlFilesToCheck = ["main.sql"];
            try {
                const configContent = await promises_1.default.readFile(configPath, "utf8");
                const config = JSON.parse(configContent);
                // Get SQL files from config
                if (config.snowflake?.objects) {
                    const configSqlFiles = config.snowflake.objects
                        .map((obj) => obj.sql_file)
                        .filter((file) => file);
                    if (configSqlFiles.length > 0) {
                        sqlFilesToCheck = configSqlFiles;
                    }
                }
            }
            catch (error) {
                // If we can't read config, stick with main.sql
            }
            // Validate each SQL file
            const sqlFilesFound = [];
            for (const sqlFile of sqlFilesToCheck) {
                const sqlPath = path_1.default.join(sqlDir, sqlFile);
                try {
                    const content = await promises_1.default.readFile(sqlPath, "utf8");
                    const trimmedContent = content.trim();
                    if (!trimmedContent) {
                        result.errors.push(`❌ ${sqlFile} is empty`);
                    }
                    else if (trimmedContent.startsWith("-- TODO:") ||
                        trimmedContent.includes("TODO:")) {
                        result.warnings.push(`⚠️  ${sqlFile} contains TODO placeholders`);
                    }
                    else {
                        sqlFilesFound.push(sqlFile);
                    }
                }
                catch (error) {
                    result.errors.push(`❌ Missing or unreadable SQL file: ${sqlFile}`);
                }
            }
            if (sqlFilesFound.length > 0) {
                this.logger.info(`   ✅ SQL files: ${sqlFilesFound.join(", ")}`);
            }
            // Check rollback.sql (REQUIRED)
            await this.validateRequiredSqlFile(sqlDir, "rollback.sql", result, "rollback");
            // Check verify.sql (REQUIRED)
            await this.validateRequiredSqlFile(sqlDir, "verify.sql", result, "verification");
        }
        catch (error) {
            result.errors.push(`❌ Missing sql/ directory`);
        }
    }
    async validateRequiredSqlFile(sqlDir, filename, result, purpose) {
        const filePath = path_1.default.join(sqlDir, filename);
        try {
            const content = await promises_1.default.readFile(filePath, "utf8");
            const trimmedContent = content.trim();
            if (!trimmedContent) {
                result.errors.push(`❌ ${filename} is empty`);
            }
            else if (trimmedContent.includes("-- TODO:") &&
                trimmedContent.includes(`TODO: Add your ${purpose}`)) {
                result.errors.push(`❌ ${filename} contains TODO placeholders - must be completed!`);
            }
            else {
                // Check if it has actual SQL statements (not just comments)
                const sqlLines = trimmedContent
                    .split("\n")
                    .map((line) => line.trim())
                    .filter((line) => line && !line.startsWith("--"));
                if (sqlLines.length === 0) {
                    result.errors.push(`❌ ${filename} has no SQL statements (only comments)`);
                }
                else {
                    this.logger.info(`   ✅ ${filename}: ${sqlLines.length} SQL statements`);
                }
            }
        }
        catch (error) {
            result.errors.push(`❌ Missing ${filename} - REQUIRED for safe deployments!`);
            if (purpose === "rollback") {
                result.errors.push(`   Create rollback script that reverses all changes in main.sql`);
            }
            else {
                result.errors.push(`   Create verification queries to check deployment success`);
            }
        }
    }
    async validateScriptsDirectory(taskPath, result) {
        const scriptsDir = path_1.default.join(taskPath, "scripts");
        try {
            await promises_1.default.access(scriptsDir);
            const entries = await promises_1.default.readdir(scriptsDir);
            const jsFiles = entries.filter((file) => file.endsWith(".js") || file.endsWith(".ts"));
            if (jsFiles.length === 0) {
                result.warnings.push(`⚠️  No JavaScript/TypeScript files in scripts/ directory`);
            }
            else {
                this.logger.info(`   ✅ scripts/: ${jsFiles.length} JavaScript/TypeScript files`);
            }
        }
        catch (error) {
            result.warnings.push(`⚠️  Missing scripts/ directory`);
        }
    }
}
exports.TaskValidator = TaskValidator;
//# sourceMappingURL=task-validator.js.map