const snowflake = require('snowflake-sdk');

// Snowflake connection parameters
const connectionOptions = {
  account: 'autodesk_stg',
  username: 'svc_s_pws_snflk_usr',
  password: 'A2S!ah%B!$1851g',
  warehouse: 'ADP_PWS_WH',
  database: 'ADP_WORKSPACES',
  schema: 'PARTNER_WEB_SERVICES_PRIVATE',
  //role: "ADP_PARTNER_WEB_SERVICES_SYSADMIN_GROUP",
  region : 'us-east-1'
};

async function updateRow(conn, resellerAccountType, resellerCsn, subscriptionId) {
  try {
     const statement = `UPDATE ADP_WORKSPACES.PARTNER_WEB_SERVICES_PRIVATE.PWS_SUBSCRIPTION_DATA_INT_1
       SET RESELLER_ACCOUNT_TYPE = ?
       WHERE RESELLER_CSN = ? AND SUBSCRIPTION_REFERENCE_NUMBER = ?`;

    const bindings = [resellerAccountType, resellerCsn, subscriptionId];

    // const statement = `
    // UPDATE ADP_WORKSPACES.PARTNER_WEB_SERVICES_PRIVATE.PWS_SUBSCRIPTION_DATA_INT_1 SET RESELLER_ACCOUNT_TYPE = 'Testtt123'
    // WHERE RESELLER_CSN = '0070069961' AND SUBSCRIPTION_REFERENCE_NUMBER = '567-81229598'`;

   // const result = await conn.execute({ sqlText: statement });
    const result = await conn.execute({ sqlText: statement, binds: bindings });

    // Check if rows were affected by the update
    if (result.rowCount === 0) {
      console.warn('No rows were updated. Verify the input parameters and data.');
    } else {
      console.log(`Updated row with RESELLER_ACCOUNT_TYPE ${resellerAccountType}`);
    }

  } catch (err) {
    console.error('Error updating row:', err);
  }
}


// Function to simulate concurrent updates
async function concurrentUpdates(conn) {
  try {
    for (let i = 1; i <= 5; i++) {
      await updateRow(
        conn,
        'Resel', // RESELLER_ACCOUNT_TYPE
        '0070069961', // RESELLER_CSN
        '567-81229598', // SubscriptionId
      );
      await new Promise(resolve => setTimeout(resolve, 1000)); // Sleep for 1 second
    }
  } catch (error) {
    console.log('Error during concurrent updates:', error);
  }
}

// Main function
async function main() {
  const conn = snowflake.createConnection(connectionOptions);

  try {
    // Connect to Snowflake
    await conn.connect();

    const numThreads = 50;
    const threads = [];

    // Start concurrent threads
    for (let i = 0; i < numThreads; i++) {
      threads.push(concurrentUpdates(conn));
    }

    // Wait for all threads to finish
    await Promise.all(threads);
  } catch (err) {
    console.error('Main function error:', err);
  } finally {
    // Close the connection
    conn.destroy();
  }
}

main().catch(err => console.error('Main function error:', err));
