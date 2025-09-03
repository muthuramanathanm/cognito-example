#!/usr/bin/env node

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import express from 'express';
import snowflake from 'snowflake-sdk';
import dotenv from 'dotenv';
import winston from 'winston';

dotenv.config();

// Setup logging
const logger = winston.createLogger({
  level: 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.json()
  ),
  transports: [
    new winston.transports.File({ filename: 'logs/error.log', level: 'error' }),
    new winston.transports.File({ filename: 'logs/combined.log' }),
    new winston.transports.Console({
      format: winston.format.simple()
    })
  ]
});

// Snowflake connection with retry logic
const createConnection = () => {
  return snowflake.createConnection({
    account: process.env.SNOWFLAKE_ACCOUNT,
    username: process.env.SNOWFLAKE_USERNAME,
    password: process.env.SNOWFLAKE_PASSWORD,
    warehouse: process.env.SNOWFLAKE_WAREHOUSE,
    database: process.env.SNOWFLAKE_DATABASE,
    schema: process.env.SNOWFLAKE_SCHEMA,
    role: process.env.SNOWFLAKE_ROLE,
    clientSessionKeepAlive: true,
    clientSessionKeepAliveHeartbeatFrequency: 3600
  });
};

let connection = createConnection();

// HTTP server for health checks and monitoring
const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ 
    status: 'healthy', 
    timestamp: new Date().toISOString(),
    uptime: process.uptime()
  });
});

// Metrics endpoint
app.get('/metrics', (req, res) => {
  res.json({
    memory: process.memoryUsage(),
    uptime: process.uptime(),
    version: process.version
  });
});

// Start HTTP server
app.listen(PORT, () => {
  logger.info(`HTTP server running on port ${PORT}`);
});

// MCP Server setup
const server = new Server(
  {
    name: 'snowflake-mcp-server',
    version: '1.0.0',
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

// Connection management
const connectToSnowflake = () => {
  return new Promise((resolve, reject) => {
    connection.connect((err, conn) => {
      if (err) {
        logger.error('Snowflake connection failed:', err);
        reject(err);
      } else {
        logger.info('Successfully connected to Snowflake');
        resolve(conn);
      }
    });
  });
};

// Initialize connection
connectToSnowflake().catch(err => {
  logger.error('Initial connection failed:', err);
  process.exit(1);
});

// Execute SQL with error handling and retries
const executeSQL = async (query) => {
  const maxRetries = 3;
  let retries = 0;

  while (retries < maxRetries) {
    try {
      return await new Promise((resolve, reject) => {
        connection.execute({
          sqlText: query,
          complete: (err, stmt, rows) => {
            if (err) {
              reject(err);
            } else {
              resolve(rows);
            }
          }
        });
      });
    } catch (error) {
      retries++;
      logger.warn(`Query failed (attempt ${retries}):`, error.message);
      
      if (retries === maxRetries) {
        throw error;
      }
      
      // Reconnect on connection errors
      if (error.message.includes('connection')) {
        connection = createConnection();
        await connectToSnowflake();
      }
      
      // Wait before retry
      await new Promise(resolve => setTimeout(resolve, 1000 * retries));
    }
  }
};

// MCP tool handlers
server.setRequestHandler('tools/call', async (request) => {
  const { name, arguments: args } = request.params;
  
  logger.info(`Tool called: ${name}`, { args });
  
  try {
    switch (name) {
      case 'execute_sql':
        const rows = await executeSQL(args.query);
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(rows, null, 2)
            }
          ]
        };
        
      case 'describe_table':
        const schema = await executeSQL(`DESCRIBE TABLE ${args.table_name}`);
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(schema, null, 2)
            }
          ]
        };
        
      case 'list_tables':
        const tables = await executeSQL('SHOW TABLES');
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(tables, null, 2)
            }
          ]
        };
        
      default:
        throw new Error(`Unknown tool: ${name}`);
    }
  } catch (error) {
    logger.error(`Tool execution failed: ${name}`, error);
    throw error;
  }
});

// List available tools
server.setRequestHandler('tools/list', async () => {
  return {
    tools: [
      {
        name: 'execute_sql',
        description: 'Execute SQL query on Snowflake',
        inputSchema: {
          type: 'object',
          properties: {
            query: {
              type: 'string',
              description: 'SQL query to execute'
            }
          },
          required: ['query']
        }
      },
      {
        name: 'describe_table',
        description: 'Get table schema information',
        inputSchema: {
          type: 'object',
          properties: {
            table_name: {
              type: 'string',
              description: 'Name of the table to describe'
            }
          },
          required: ['table_name']
        }
      },
      {
        name: 'list_tables',
        description: 'List all tables in the current schema',
        inputSchema: {
          type: 'object',
          properties: {},
          required: []
        }
      }
    ]
  };
});

// Graceful shutdown
process.on('SIGTERM', () => {
  logger.info('Received SIGTERM, shutting down gracefully');
  connection.destroy((err) => {
    if (err) logger.error('Error closing Snowflake connection:', err);
    process.exit(0);
  });
});

// Start MCP server
const transport = new StdioServerTransport();
await server.connect(transport);
logger.info('MCP server started');