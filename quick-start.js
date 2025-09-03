#!/usr/bin/env node

/**
 * Quick Start Script for Confluence Integration
 *
 * This script helps you get started quickly with Confluence integration
 * by providing interactive setup and basic operations.
 */

const ConfluenceClient = require("./confluence-integration-example");
require("dotenv").config({ path: "confluence-config.env" });

async function quickStart() {
  console.log("🚀 Confluence Integration Quick Start\n");

  // Check environment variables
  const requiredEnvVars = [
    "CONFLUENCE_BASE_URL",
    "CONFLUENCE_EMAIL",
    "CONFLUENCE_TOKEN",
  ];
  const missingVars = requiredEnvVars.filter(
    (varName) => !process.env[varName]
  );

  if (missingVars.length > 0) {
    console.error("❌ Missing required environment variables:");
    missingVars.forEach((varName) => console.error(`   - ${varName}`));
    console.log(
      "\n📝 Please update your confluence-config.env file with the required values."
    );
    console.log(
      "   You can generate a token at: https://id.atlassian.com/manage-profile/security/api-tokens\n"
    );
    process.exit(1);
  }

  // Initialize Confluence client
  const confluence = new ConfluenceClient(
    process.env.CONFLUENCE_BASE_URL,
    process.env.CONFLUENCE_EMAIL,
    process.env.CONFLUENCE_TOKEN
  );

  try {
    console.log("🔍 Testing connection to Confluence...");

    // Test connection by getting user info
    const spaces = await confluence.client.get("/space?limit=1");
    console.log("✅ Connection successful!\n");

    // Get available spaces
    console.log("📚 Available Spaces:");
    const allSpaces = await confluence.client.get("/space?limit=10");
    allSpaces.data.results.forEach((space) => {
      console.log(`   - ${space.key}: ${space.name}`);
    });
    console.log();

    // Use default space or first available
    const spaceKey =
      process.env.CONFLUENCE_SPACE_KEY || allSpaces.data.results[0]?.key;

    if (!spaceKey) {
      console.error("❌ No spaces available or space key not configured");
      process.exit(1);
    }

    console.log(`🎯 Using space: ${spaceKey}\n`);

    // Create a sample page
    console.log("📄 Creating a sample page...");
    const samplePage = await confluence.createPage(
      spaceKey,
      `API Integration Test - ${new Date().toISOString().split("T")[0]}`,
      `
        <h1>API Integration Test Page</h1>
        <p>This page was created automatically by the Confluence integration script.</p>

        <h2>Integration Details</h2>
        <ul>
          <li><strong>Created:</strong> ${new Date().toLocaleString()}</li>
          <li><strong>Space:</strong> ${spaceKey}</li>
          <li><strong>Integration:</strong> Node.js Confluence API</li>
        </ul>

        <h2>Next Steps</h2>
        <p>You can now:</p>
        <ul>
          <li>Update this page content</li>
          <li>Add comments</li>
          <li>Upload attachments</li>
          <li>Create child pages</li>
        </ul>

        <ac:structured-macro ac:name="info">
          <ac:rich-text-body>
            <p>This page was created using the Confluence REST API integration.</p>
          </ac:rich-text-body>
        </ac:structured-macro>
      `
    );

    console.log(`✅ Sample page created successfully!`);
    console.log(`   Title: ${samplePage.title}`);
    console.log(
      `   URL: ${process.env.CONFLUENCE_BASE_URL}/wiki${samplePage._links.webui}`
    );
    console.log(`   ID: ${samplePage.id}\n`);

    // Add a comment to the page
    console.log("💬 Adding a comment to the page...");
    await confluence.addComment(
      samplePage.id,
      "<p>This is an automated comment added via the API integration.</p>"
    );
    console.log("✅ Comment added successfully!\n");

    // Search for the created page
    console.log("🔍 Testing search functionality...");
    const searchResults = await confluence.searchPages(
      "API Integration Test",
      spaceKey
    );
    console.log(
      `✅ Search completed. Found ${searchResults.length} results.\n`
    );

    // Show summary
    console.log("🎉 Quick start completed successfully!");
    console.log("\n📋 Summary of operations performed:");
    console.log("   ✅ Connection tested");
    console.log("   ✅ Spaces listed");
    console.log("   ✅ Sample page created");
    console.log("   ✅ Comment added");
    console.log("   ✅ Search tested");

    console.log("\n🛠️  Available integration files:");
    console.log("   - confluence-integration-example.js (Basic operations)");
    console.log("   - confluence-advanced-integration.js (Advanced patterns)");
    console.log(
      "   - templates/api-documentation-template.html (Page template)"
    );

    console.log("\n📖 Next steps:");
    console.log("   1. Explore the integration examples");
    console.log("   2. Customize templates for your needs");
    console.log("   3. Implement your specific use cases");
    console.log("   4. Set up automated content synchronization");
  } catch (error) {
    console.error("❌ Quick start failed:", error.message);

    if (error.response) {
      console.error("   Status:", error.response.status);
      console.error(
        "   Details:",
        error.response.data?.message || "No additional details"
      );
    }

    console.log("\n🔧 Troubleshooting tips:");
    console.log("   1. Verify your Confluence URL is correct");
    console.log("   2. Check that your email and token are valid");
    console.log(
      "   3. Ensure you have permissions to create pages in the space"
    );
    console.log(
      "   4. Try accessing Confluence web interface to verify credentials"
    );

    process.exit(1);
  }
}

// Helper function to create sample API documentation
async function createApiDocumentation(confluence, spaceKey) {
  const apiSpecs = [
    {
      name: "Subscription API",
      description: "API for managing subscription data",
      version: "v2",
      baseUrl: "https://api.example.com/v2",
      authType: "Bearer Token",
      endpoints: [
        {
          method: "GET",
          path: "/subscriptions",
          description: "Get list of subscriptions",
          authRequired: true,
        },
        {
          method: "POST",
          path: "/subscriptions",
          description: "Create new subscription",
          authRequired: true,
        },
      ],
      examples: [
        {
          title: "Get Subscriptions",
          requestLanguage: "bash",
          requestCode:
            'curl -X GET "https://api.example.com/v2/subscriptions" -H "Authorization: Bearer YOUR_TOKEN"',
          responseCode: '{"subscriptions": [{"id": 1, "status": "active"}]}',
        },
      ],
    },
  ];

  console.log("📚 Creating API documentation...");

  for (const spec of apiSpecs) {
    const content = generateApiContent(spec);
    const page = await confluence.createPage(
      spaceKey,
      `${spec.name} Documentation`,
      content
    );

    console.log(`   ✅ Created: ${spec.name} Documentation`);
  }
}

function generateApiContent(spec) {
  let content = `<h1>${spec.name} Documentation</h1>`;
  content += `<p>${spec.description}</p>`;

  content += "<h2>Endpoints</h2>";
  content += "<table><tr><th>Method</th><th>Path</th><th>Description</th></tr>";

  spec.endpoints.forEach((endpoint) => {
    content += `<tr><td><code>${endpoint.method}</code></td><td><code>${endpoint.path}</code></td><td>${endpoint.description}</td></tr>`;
  });

  content += "</table>";

  return content;
}

// Run quick start
if (require.main === module) {
  quickStart().catch(console.error);
}

module.exports = { quickStart };
