# 🔗 Atlassian Confluence Wiki Integration

This project provides comprehensive integration with Atlassian Confluence Wiki pages using the REST API.

## 🚀 Quick Start

### 1. Prerequisites
- Node.js (v14 or higher)
- Atlassian Confluence account with API access
- Personal Access Token

### 2. Installation

```bash
# Install dependencies
npm install

# Copy and configure environment variables
cp confluence-config.env .env
```

### 3. Configuration

Edit `.env` file with your Confluence details:

```bash
CONFLUENCE_BASE_URL=https://your-company.atlassian.net
CONFLUENCE_EMAIL=your-email@company.com
CONFLUENCE_TOKEN=your-personal-access-token
CONFLUENCE_SPACE_KEY=MYSPACE
```

**Generate Personal Access Token:**
1. Go to [Atlassian Account Settings](https://id.atlassian.com/manage-profile/security/api-tokens)
2. Click "Create API token"
3. Copy the token to your `.env` file

### 4. Test Integration

```bash
# Run quick start script
node quick-start.js
```

## 📚 Features

### Basic Operations
- ✅ Create, read, update, delete pages
- ✅ Search pages and content
- ✅ Manage comments
- ✅ Upload and manage attachments
- ✅ Work with spaces

### Advanced Features
- ✅ Batch operations with retry logic
- ✅ Template-based page creation
- ✅ Content synchronization
- ✅ API documentation generation
- ✅ Page hierarchy management
- ✅ Real-time change monitoring

## 🛠️ Usage Examples

### Basic Page Operations

```javascript
const ConfluenceClient = require('./confluence-integration-example');

const confluence = new ConfluenceClient(
  process.env.CONFLUENCE_BASE_URL,
  process.env.CONFLUENCE_EMAIL,
  process.env.CONFLUENCE_TOKEN
);

// Create a page
const page = await confluence.createPage(
  'MYSPACE',
  'My New Page',
  '<h1>Hello World</h1><p>This is my first page!</p>'
);

// Update the page
await confluence.updatePage(
  page.id,
  'Updated Page Title',
  '<h1>Updated Content</h1><p>This page has been updated.</p>',
  page.version.number
);

// Search for pages
const results = await confluence.searchPages('API documentation', 'MYSPACE');
```

### Advanced Integration

```javascript
const AdvancedConfluenceIntegration = require('./confluence-advanced-integration');

const integration = new AdvancedConfluenceIntegration(
  process.env.CONFLUENCE_BASE_URL,
  process.env.CONFLUENCE_EMAIL,
  process.env.CONFLUENCE_TOKEN
);

// Batch create pages with templates
const pagesData = [
  {
    title: 'API Overview',
    content: '<h1>API Overview</h1><p>Overview content here.</p>'
  },
  {
    title: 'Getting Started',
    content: '<h1>Getting Started</h1><p>Getting started guide.</p>'
  }
];

const results = await integration.batchCreatePages('MYSPACE', pagesData);

// Create page hierarchy
const hierarchy = [
  {
    title: 'Documentation',
    content: '<h1>Documentation</h1>',
    children: [
      {
        title: 'API Reference',
        content: '<h1>API Reference</h1>'
      },
      {
        title: 'Tutorials',
        content: '<h1>Tutorials</h1>'
      }
    ]
  }
];

await integration.createPageHierarchy('MYSPACE', hierarchy);
```

## 📋 API Reference

### ConfluenceClient Methods

| Method | Description | Parameters |
|--------|-------------|------------|
| `getSpace(spaceKey)` | Get space information | `spaceKey`: Space key |
| `getPages(spaceKey, limit)` | List pages in space | `spaceKey`: Space key, `limit`: Max results |
| `getPageContent(pageId)` | Get page content | `pageId`: Page ID |
| `searchPages(query, spaceKey)` | Search pages | `query`: Search term, `spaceKey`: Space key |
| `createPage(spaceKey, title, content, parentId)` | Create new page | Space, title, content, parent ID |
| `updatePage(pageId, title, content, version)` | Update existing page | Page ID, title, content, version |
| `deletePage(pageId)` | Delete page | `pageId`: Page ID |
| `addComment(pageId, comment)` | Add comment to page | Page ID, comment content |
| `getAttachments(pageId)` | Get page attachments | `pageId`: Page ID |
| `uploadAttachment(pageId, filePath, fileName, comment)` | Upload attachment | Page ID, file path, name, comment |

### AdvancedConfluenceIntegration Methods

| Method | Description | Use Case |
|--------|-------------|----------|
| `batchCreatePages(spaceKey, pagesData, templatePath)` | Create multiple pages | Bulk content creation |
| `syncContent(spaceKey, contentSource, options)` | Sync external content | Content synchronization |
| `generateApiDocumentation(spaceKey, apiSpecs, parentPageId)` | Generate API docs | Documentation automation |
| `createPageHierarchy(spaceKey, structure, parentId)` | Create nested pages | Structured documentation |
| `monitorPageChanges(spaceKey, callback, interval)` | Monitor changes | Real-time updates |

## 🎨 Templates

### API Documentation Template

Located in `templates/api-documentation-template.html`, this template provides:

- Overview section
- Authentication details
- Endpoint documentation
- Request/response examples
- Error handling guide
- Rate limiting information

### Using Templates

```javascript
const template = await fs.readFile('templates/api-documentation-template.html', 'utf8');
const content = integration.processTemplate(template, {
  title: 'My API',
  version: 'v1.0',
  baseUrl: 'https://api.example.com',
  description: 'My awesome API description'
});
```

## 🔧 Configuration Options

### Environment Variables

| Variable | Description | Required |
|----------|-------------|----------|
| `CONFLUENCE_BASE_URL` | Your Confluence instance URL | ✅ |
| `CONFLUENCE_EMAIL` | Your Atlassian account email | ✅ |
| `CONFLUENCE_TOKEN` | Personal access token | ✅ |
| `CONFLUENCE_SPACE_KEY` | Default space key | ❌ |
| `CONFLUENCE_PARENT_PAGE_ID` | Default parent page ID | ❌ |

### Client Options

```javascript
const confluence = new ConfluenceClient(baseUrl, email, token);

// Configure retry settings
confluence.retryAttempts = 3;
confluence.retryDelay = 1000;
```

## 🚨 Error Handling

The integration includes comprehensive error handling:

```javascript
try {
  const page = await confluence.createPage('SPACE', 'Title', 'Content');
} catch (error) {
  if (error.response?.status === 400) {
    console.error('Bad request:', error.response.data);
  } else if (error.response?.status === 403) {
    console.error('Permission denied');
  } else {
    console.error('Unexpected error:', error.message);
  }
}
```

## 🔒 Security Best Practices

1. **Use Personal Access Tokens** instead of passwords
2. **Store credentials securely** in environment variables
3. **Limit token permissions** to minimum required
4. **Rotate tokens regularly**
5. **Use HTTPS only** for API calls
6. **Validate input data** before sending to API

## 📊 Rate Limiting

Confluence has rate limits:
- **Standard**: 10 requests per second
- **Premium**: 20 requests per second

The integration includes automatic retry logic and delays between requests.

## 🐛 Troubleshooting

### Common Issues

1. **Authentication Failed**
   - Verify email and token are correct
   - Check token hasn't expired
   - Ensure account has API access

2. **Permission Denied**
   - Verify space permissions
   - Check if space exists
   - Ensure account can create pages

3. **Rate Limiting**
   - Reduce request frequency
   - Implement backoff strategy
   - Use batch operations

### Debug Mode

```javascript
// Enable detailed logging
process.env.DEBUG = 'confluence:*';
```

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests
5. Submit a pull request

## 📄 License

MIT License - see LICENSE file for details.

## 🆘 Support

- [Confluence REST API Documentation](https://developer.atlassian.com/cloud/confluence/rest/v2/)
- [Atlassian Community](https://community.atlassian.com/)
- [API Token Management](https://id.atlassian.com/manage-profile/security/api-tokens)

## 🔗 Related Resources

- [Confluence Storage Format](https://confluence.atlassian.com/doc/confluence-storage-format-790796544.html)
- [Confluence Macros](https://confluence.atlassian.com/doc/macros-139387.html)
- [Atlassian Connect](https://developer.atlassian.com/cloud/confluence/atlassian-connect/)
