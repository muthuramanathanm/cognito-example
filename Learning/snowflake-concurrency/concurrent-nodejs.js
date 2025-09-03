const Snowflake = require('snowflake-sdk');
const { v4: uuidv4 } = require('uuid');

// Snowflake connection details
const connectionConfig = {
  user: '<your_username>',
  password: '<your_password>',
  account: '<your_account>',
  warehouse: '<your_warehouse>',
  database: '<your_database>',
  schema: '<your_schema>',
};

// Table and column names (replace with your actual table and column)
const tableName = '<your_table_name>';
const columnName = '<your_column_name>';

// Number of concurrent clients to simulate (adjust as needed)
const numClients = 10;

// Function to generate random data for updates
const generateRandomData = () => {
  // Implement your logic to generate random data suitable for your column type
  return Math.floor(Math.random() * 100); // Example: Generate random integers
};

async function main() {
  // Create a Snowflake connection
  const conn = new Snowflake(connectionConfig);
  await conn.connect();

  // Create a prepared statement for updating the row
  const updateStmt = await conn.prepare(`
    UPDATE ${tableName}
    SET ${columnName} = ?
    WHERE ${columnName} = ?
  `);

  // Array to store client IDs for tracking
  const clientIds = [];

  // Run concurrent updates from multiple clients
  for (let i = 0; i < numClients; i++) {
    const clientId = uuidv4();
    clientIds.push(clientId);

    (async () => {
      try {
        // Get the original value of the column
        const originalValue = await conn.execute(`
          SELECT ${columnName}
          FROM ${tableName}
          WHERE ${columnName} = ?
        `, [generateRandomData()]);

        // Simulate a small delay to increase the chance of conflicts
        await new Promise((resolve) => setTimeout(resolve, Math.random() * 100));

        // Update the row with a new value
        const updatedValue = generateRandomData();
        const result = await updateStmt.execute({
          rows: [[updatedValue, originalValue[0]]]
        });

        console.log(`Client ${clientId}: Updated row with new value ${updatedValue}`);
      } catch (error) {
        // Handle errors appropriately, e.g., log them or retry updates
        console.error(`Client ${clientId} error:`, error);
      }
    })();
  }

  // Wait for all clients to finish
  await Promise.all(clientIds.map(() => new Promise((resolve) => resolve())));

  // Close the connection
  await conn.close();
}

main();
