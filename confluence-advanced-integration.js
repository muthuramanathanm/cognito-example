/**
 * Advanced Confluence Integration Patterns
 *
 * This file demonstrates advanced integration patterns including:
 * - Batch operations
 * - Error handling and retry logic
 * - Template-based page creation
 * - Content synchronization
 */

const ConfluenceClient = require("./confluence-integration-example");
const fs = require("fs").promises;

class AdvancedConfluenceIntegration {
  constructor(baseUrl, email, token) {
    this.confluence = new ConfluenceClient(baseUrl, email, token);
    this.retryAttempts = 3;
    this.retryDelay = 1000;
  }

  /**
   * Retry wrapper for API calls
   */
  async withRetry(operation, attempts = this.retryAttempts) {
    for (let i = 0; i < attempts; i++) {
      try {
        return await operation();
      } catch (error) {
        if (i === attempts - 1) throw error;

        console.warn(
          `Attempt ${i + 1} failed, retrying in ${this.retryDelay}ms...`
        );
        await new Promise((resolve) => setTimeout(resolve, this.retryDelay));
      }
    }
  }

  /**
   * Batch create pages from templates
   */
  async batchCreatePages(spaceKey, pagesData, templatePath = null) {
    const results = [];
    let template = "";

    if (templatePath) {
      template = await fs.readFile(templatePath, "utf8");
    }

    for (const pageData of pagesData) {
      try {
        let content = pageData.content;

        // Use template if provided
        if (template) {
          content = this.processTemplate(template, pageData.variables || {});
        }

        const result = await this.withRetry(async () => {
          return await this.confluence.createPage(
            spaceKey,
            pageData.title,
            content,
            pageData.parentId
          );
        });

        results.push({ success: true, page: result });
        console.log(`✅ Created page: ${pageData.title}`);

        // Add delay between requests to avoid rate limiting
        await new Promise((resolve) => setTimeout(resolve, 500));
      } catch (error) {
        results.push({
          success: false,
          title: pageData.title,
          error: error.message,
        });
        console.error(
          `❌ Failed to create page: ${pageData.title}`,
          error.message
        );
      }
    }

    return results;
  }

  /**
   * Process template with variables
   */
  processTemplate(template, variables) {
    let processed = template;

    Object.entries(variables).forEach(([key, value]) => {
      const regex = new RegExp(`{{${key}}}`, "g");
      processed = processed.replace(regex, value);
    });

    return processed;
  }

  /**
   * Sync content from external source
   */
  async syncContent(spaceKey, contentSource, options = {}) {
    const {
      updateExisting = true,
      createNew = true,
      deleteOrphaned = false,
    } = options;

    const existingPages = await this.confluence.getPages(spaceKey);
    const existingTitles = existingPages.map((page) => page.title);
    const syncResults = [];

    for (const content of contentSource) {
      try {
        const existingPage = existingPages.find(
          (page) => page.title === content.title
        );

        if (existingPage && updateExisting) {
          // Update existing page
          const pageContent = await this.confluence.getPageContent(
            existingPage.id
          );

          if (pageContent.body.storage.value !== content.body) {
            await this.withRetry(async () => {
              return await this.confluence.updatePage(
                existingPage.id,
                content.title,
                content.body,
                pageContent.version.number
              );
            });

            syncResults.push({
              action: "updated",
              title: content.title,
              success: true,
            });
            console.log(`🔄 Updated page: ${content.title}`);
          } else {
            syncResults.push({
              action: "skipped",
              title: content.title,
              reason: "no changes",
            });
          }
        } else if (!existingPage && createNew) {
          // Create new page
          await this.withRetry(async () => {
            return await this.confluence.createPage(
              spaceKey,
              content.title,
              content.body,
              content.parentId
            );
          });

          syncResults.push({
            action: "created",
            title: content.title,
            success: true,
          });
          console.log(`➕ Created page: ${content.title}`);
        }

        // Add delay between operations
        await new Promise((resolve) => setTimeout(resolve, 300));
      } catch (error) {
        syncResults.push({
          action: "failed",
          title: content.title,
          error: error.message,
        });
        console.error(`❌ Failed to sync: ${content.title}`, error.message);
      }
    }

    // Handle orphaned pages
    if (deleteOrphaned) {
      const sourceTitles = contentSource.map((content) => content.title);
      const orphanedPages = existingPages.filter(
        (page) => !sourceTitles.includes(page.title)
      );

      for (const orphanedPage of orphanedPages) {
        try {
          await this.withRetry(async () => {
            return await this.confluence.deletePage(orphanedPage.id);
          });

          syncResults.push({
            action: "deleted",
            title: orphanedPage.title,
            success: true,
          });
          console.log(`🗑️ Deleted orphaned page: ${orphanedPage.title}`);
        } catch (error) {
          syncResults.push({
            action: "delete_failed",
            title: orphanedPage.title,
            error: error.message,
          });
        }
      }
    }

    return syncResults;
  }

  /**
   * Generate documentation from API specs
   */
  async generateApiDocumentation(spaceKey, apiSpecs, parentPageId = null) {
    const results = [];

    for (const spec of apiSpecs) {
      try {
        const content = this.generateApiPageContent(spec);

        const page = await this.withRetry(async () => {
          return await this.confluence.createPage(
            spaceKey,
            `API: ${spec.name}`,
            content,
            parentPageId
          );
        });

        results.push({ success: true, spec: spec.name, page });
        console.log(`📚 Generated API docs: ${spec.name}`);
      } catch (error) {
        results.push({
          success: false,
          spec: spec.name,
          error: error.message,
        });
        console.error(
          `❌ Failed to generate docs for: ${spec.name}`,
          error.message
        );
      }
    }

    return results;
  }

  /**
   * Generate API page content from specification
   */
  generateApiPageContent(spec) {
    let content = `<h1>${spec.name} API Documentation</h1>`;

    if (spec.description) {
      content += `<p>${spec.description}</p>`;
    }

    content += "<h2>Endpoints</h2>";
    content +=
      "<table><tr><th>Method</th><th>Endpoint</th><th>Description</th></tr>";

    if (spec.endpoints) {
      spec.endpoints.forEach((endpoint) => {
        content += `<tr>
          <td><code>${endpoint.method}</code></td>
          <td><code>${endpoint.path}</code></td>
          <td>${endpoint.description || ""}</td>
        </tr>`;
      });
    }

    content += "</table>";

    if (spec.examples) {
      content += "<h2>Examples</h2>";
      spec.examples.forEach((example) => {
        content += `<h3>${example.title}</h3>`;
        content += `<ac:structured-macro ac:name="code">
          <ac:parameter ac:name="language">${
            example.language || "json"
          }</ac:parameter>
          <ac:plain-text-body><![CDATA[${example.code}]]></ac:plain-text-body>
        </ac:structured-macro>`;
      });
    }

    return content;
  }

  /**
   * Create page hierarchy from structure
   */
  async createPageHierarchy(spaceKey, structure, parentId = null) {
    const results = [];

    for (const item of structure) {
      try {
        const page = await this.withRetry(async () => {
          return await this.confluence.createPage(
            spaceKey,
            item.title,
            item.content || "<p>This page was created automatically.</p>",
            parentId
          );
        });

        results.push({ success: true, title: item.title, page });
        console.log(`📄 Created page: ${item.title}`);

        // Create child pages if they exist
        if (item.children && item.children.length > 0) {
          const childResults = await this.createPageHierarchy(
            spaceKey,
            item.children,
            page.id
          );
          results.push(...childResults);
        }

        // Add delay between page creation
        await new Promise((resolve) => setTimeout(resolve, 500));
      } catch (error) {
        results.push({
          success: false,
          title: item.title,
          error: error.message,
        });
        console.error(`❌ Failed to create page: ${item.title}`, error.message);
      }
    }

    return results;
  }

  /**
   * Monitor page changes
   */
  async monitorPageChanges(spaceKey, callback, interval = 60000) {
    let lastCheck = new Date();

    setInterval(async () => {
      try {
        const pages = await this.confluence.getPages(spaceKey);
        const recentlyModified = pages.filter(
          (page) => new Date(page.version.when) > lastCheck
        );

        if (recentlyModified.length > 0) {
          callback(recentlyModified);
        }

        lastCheck = new Date();
      } catch (error) {
        console.error("Error monitoring page changes:", error.message);
      }
    }, interval);
  }
}

// Usage Examples
async function demonstrateAdvancedFeatures() {
  const integration = new AdvancedConfluenceIntegration(
    process.env.CONFLUENCE_BASE_URL,
    process.env.CONFLUENCE_EMAIL,
    process.env.CONFLUENCE_TOKEN
  );

  try {
    // Example 1: Batch create pages
    const pagesData = [
      {
        title: "API Overview",
        content:
          "<h1>API Overview</h1><p>This page provides an overview of our APIs.</p>",
      },
      {
        title: "Authentication Guide",
        content:
          "<h1>Authentication</h1><p>How to authenticate with our APIs.</p>",
      },
    ];

    const batchResults = await integration.batchCreatePages(
      "MYSPACE",
      pagesData
    );
    console.log("Batch creation results:", batchResults);

    // Example 2: Create page hierarchy
    const hierarchy = [
      {
        title: "Development Guide",
        content:
          "<h1>Development Guide</h1><p>Main development documentation.</p>",
        children: [
          {
            title: "Getting Started",
            content:
              "<h1>Getting Started</h1><p>How to get started with development.</p>",
          },
          {
            title: "Best Practices",
            content:
              "<h1>Best Practices</h1><p>Development best practices.</p>",
          },
        ],
      },
    ];

    const hierarchyResults = await integration.createPageHierarchy(
      "MYSPACE",
      hierarchy
    );
    console.log("Hierarchy creation results:", hierarchyResults);

    // Example 3: Monitor changes
    integration.monitorPageChanges("MYSPACE", (modifiedPages) => {
      console.log(
        `${modifiedPages.length} pages were recently modified:`,
        modifiedPages.map((p) => p.title)
      );
    });
  } catch (error) {
    console.error("Advanced features demo failed:", error.message);
  }
}

module.exports = AdvancedConfluenceIntegration;

// Run demo if this file is executed directly
if (require.main === module) {
  require("dotenv").config({ path: "confluence-config.env" });
  demonstrateAdvancedFeatures();
}
