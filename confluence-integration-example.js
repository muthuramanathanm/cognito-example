/**
 * Atlassian Confluence Integration Example
 *
 * This example shows how to integrate with Confluence Wiki pages
 * using the REST API for common operations.
 */

const axios = require("axios");

class ConfluenceClient {
  constructor(baseUrl, email, token) {
    this.baseUrl = baseUrl;
    this.auth = Buffer.from(`${email}:${token}`).toString("base64");

    this.client = axios.create({
      baseURL: `${baseUrl}/wiki/rest/api`,
      headers: {
        Authorization: `Basic ${this.auth}`,
        Accept: "application/json",
        "Content-Type": "application/json",
      },
    });
  }

  /**
   * Get space information
   */
  async getSpace(spaceKey) {
    try {
      const response = await this.client.get(`/space/${spaceKey}`);
      return response.data;
    } catch (error) {
      console.error(
        "Error fetching space:",
        error.response?.data || error.message
      );
      throw error;
    }
  }

  /**
   * List pages in a space
   */
  async getPages(spaceKey, limit = 50) {
    try {
      const response = await this.client.get(`/space/${spaceKey}/content`, {
        params: {
          type: "page",
          limit: limit,
          expand: "version,space",
        },
      });
      return response.data.results;
    } catch (error) {
      console.error(
        "Error fetching pages:",
        error.response?.data || error.message
      );
      throw error;
    }
  }

  /**
   * Get page content by ID
   */
  async getPageContent(pageId) {
    try {
      const response = await this.client.get(`/content/${pageId}`, {
        params: {
          expand: "body.storage,version,space,ancestors",
        },
      });
      return response.data;
    } catch (error) {
      console.error(
        "Error fetching page content:",
        error.response?.data || error.message
      );
      throw error;
    }
  }

  /**
   * Search for pages
   */
  async searchPages(query, spaceKey = null) {
    try {
      const cql = spaceKey
        ? `text ~ "${query}" AND space = "${spaceKey}"`
        : `text ~ "${query}"`;

      const response = await this.client.get("/search", {
        params: {
          cql: cql,
          expand: "content.version,content.space",
        },
      });
      return response.data.results;
    } catch (error) {
      console.error(
        "Error searching pages:",
        error.response?.data || error.message
      );
      throw error;
    }
  }

  /**
   * Create a new page
   */
  async createPage(spaceKey, title, content, parentId = null) {
    try {
      const pageData = {
        type: "page",
        title: title,
        space: {
          key: spaceKey,
        },
        body: {
          storage: {
            value: content,
            representation: "storage",
          },
        },
      };

      if (parentId) {
        pageData.ancestors = [{ id: parentId }];
      }

      const response = await this.client.post("/content", pageData);
      return response.data;
    } catch (error) {
      console.error(
        "Error creating page:",
        error.response?.data || error.message
      );
      throw error;
    }
  }

  /**
   * Update an existing page
   */
  async updatePage(pageId, title, content, version) {
    try {
      const updateData = {
        id: pageId,
        type: "page",
        title: title,
        body: {
          storage: {
            value: content,
            representation: "storage",
          },
        },
        version: {
          number: version + 1,
        },
      };

      const response = await this.client.put(`/content/${pageId}`, updateData);
      return response.data;
    } catch (error) {
      console.error(
        "Error updating page:",
        error.response?.data || error.message
      );
      throw error;
    }
  }

  /**
   * Delete a page
   */
  async deletePage(pageId) {
    try {
      await this.client.delete(`/content/${pageId}`);
      return true;
    } catch (error) {
      console.error(
        "Error deleting page:",
        error.response?.data || error.message
      );
      throw error;
    }
  }

  /**
   * Add comment to a page
   */
  async addComment(pageId, comment) {
    try {
      const commentData = {
        type: "comment",
        container: {
          id: pageId,
          type: "page",
        },
        body: {
          storage: {
            value: comment,
            representation: "storage",
          },
        },
      };

      const response = await this.client.post("/content", commentData);
      return response.data;
    } catch (error) {
      console.error(
        "Error adding comment:",
        error.response?.data || error.message
      );
      throw error;
    }
  }

  /**
   * Get page attachments
   */
  async getAttachments(pageId) {
    try {
      const response = await this.client.get(
        `/content/${pageId}/child/attachment`
      );
      return response.data.results;
    } catch (error) {
      console.error(
        "Error fetching attachments:",
        error.response?.data || error.message
      );
      throw error;
    }
  }

  /**
   * Upload attachment to a page
   */
  async uploadAttachment(pageId, filePath, fileName, comment = "") {
    try {
      const FormData = require("form-data");
      const fs = require("fs");

      const form = new FormData();
      form.append("file", fs.createReadStream(filePath), fileName);
      form.append("comment", comment);

      const response = await axios.post(
        `${this.baseUrl}/wiki/rest/api/content/${pageId}/child/attachment`,
        form,
        {
          headers: {
            ...form.getHeaders(),
            Authorization: `Basic ${this.auth}`,
            "X-Atlassian-Token": "no-check",
          },
        }
      );
      return response.data;
    } catch (error) {
      console.error(
        "Error uploading attachment:",
        error.response?.data || error.message
      );
      throw error;
    }
  }
}

// Usage Example
async function main() {
  // Initialize client
  const confluence = new ConfluenceClient(
    process.env.CONFLUENCE_BASE_URL,
    process.env.CONFLUENCE_EMAIL,
    process.env.CONFLUENCE_TOKEN
  );

  try {
    // Example: Get space information
    const space = await confluence.getSpace("MYSPACE");
    console.log("Space Info:", space.name);

    // Example: List pages in space
    const pages = await confluence.getPages("MYSPACE");
    console.log(`Found ${pages.length} pages`);

    // Example: Search for pages
    const searchResults = await confluence.searchPages(
      "API documentation",
      "MYSPACE"
    );
    console.log(`Search found ${searchResults.length} results`);

    // Example: Create a new page
    const newPage = await confluence.createPage(
      "MYSPACE",
      "API Integration Guide",
      "<h1>API Integration</h1><p>This page contains API integration guidelines.</p>"
    );
    console.log("Created page:", newPage.title);

    // Example: Update the page
    const pageContent = await confluence.getPageContent(newPage.id);
    await confluence.updatePage(
      newPage.id,
      "Updated API Integration Guide",
      "<h1>Updated API Integration</h1><p>This page contains updated API integration guidelines.</p>",
      pageContent.version.number
    );
    console.log("Page updated successfully");
  } catch (error) {
    console.error("Integration failed:", error.message);
  }
}

// Export the class for use in other modules
module.exports = ConfluenceClient;

// Run example if this file is executed directly
if (require.main === module) {
  main();
}
