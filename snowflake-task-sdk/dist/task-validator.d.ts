import { ValidationResult } from "./types";
export declare class TaskValidator {
    private logger;
    constructor();
    validateTask(taskPath: string): Promise<ValidationResult>;
    validateMultipleTasks(tasksDir: string): Promise<ValidationResult[]>;
    private validateTaskConfig;
    private validateSqlFiles;
    private validateRequiredSqlFile;
    private validateScriptsDirectory;
}
//# sourceMappingURL=task-validator.d.ts.map