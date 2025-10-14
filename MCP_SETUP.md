# Newman MCP Server - Setup Guide

Complete guide for setting up and using the Newman MCP server.

## Table of Contents
- [Prerequisites](#prerequisites)
- [Installation](#installation)
- [Configuration](#configuration)
- [Running the Server](#running-the-server)
- [Testing](#testing)
- [VS Code Integration](#vs-code-integration)
- [CI/CD Integration](#cicd-integration)
- [Best Practices](#best-practices)
- [Troubleshooting](#troubleshooting)

## Prerequisites

### Required
- Docker and Docker Compose (recommended) OR Node.js 18+
- Postman API key (get from https://postman.co/settings/me/api-keys)

### Optional
- Postman account with collections
- VS Code with AI assistant extensions

## Installation

### Method 1: Docker (Recommended)

1. **Clone the repository:**
   ```bash
   git clone <repository-url>
   cd newman-mcp
   ```

2. **Build the Docker image:**
   ```bash
   docker build -t newman-mcp-server -f Dockerfile.mcp .
   ```

3. **Configure MCP client:**
   Copy `mcp.json` to your IDE configuration and add your Postman API key

### Method 2: Node.js

1. **Clone and install:**
   ```bash
   git clone <repository-url>
   cd newman-mcp
   npm install
   ```

2. **Configure environment:**
   ```bash
   cp .env.example .env
   # Edit .env with your settings
   ```

3. **Configure MCP client:**
   Use the `newman-local` configuration from `mcp.json`
   
   The server will be invoked on-demand by your MCP client

## Configuration

### Environment Variables

Create a `.env` file with these variables:

```bash
# Required: Your Postman API Key
POSTMAN_API_KEY=PMAK-xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx

# Optional: Default workspace ID
POSTMAN_WORKSPACE_ID=12345678-1234-1234-1234-123456789abc

# Server Configuration
MCP_PORT=3000              # Port for MCP server
MCP_HOST=0.0.0.0          # Host binding
NODE_ENV=production        # Environment mode

# Workspace Directory
WORKSPACE_DIR=/etc/newman  # Collection/report directory
```

### Getting Your Postman API Key

1. Go to https://postman.co/settings/me/api-keys
2. Click "Generate API Key"
3. Give it a name (e.g., "Newman MCP Server")
4. Copy the key and add it to your `.env` file

### Finding Your Workspace ID

1. Open Postman
2. Go to Workspaces
3. Select your workspace
4. Look at the URL: `https://app.getpostman.com/workspace/:workspace_id`
5. Copy the workspace ID from the URL

## Running the Server

The server runs automatically via stdio transport when your MCP client (VS Code, etc.) invokes it.

### Docker Mode

The server is invoked via:
```bash
docker run -i --rm -v $(pwd):/etc/newman -e POSTMAN_API_KEY newman-mcp-server
```

Your MCP client handles this automatically based on your `mcp.json` configuration.

### Node.js Mode

The server is invoked via:
```bash
node src/server.js
```

Your MCP client handles this automatically.

### Verify Configuration

Check your IDE's MCP configuration:
- Look for `mcp.json` in your IDE settings
- Verify `POSTMAN_API_KEY` is set
- Check IDE logs for MCP server startup messages

## Testing

### Run Test Suite

```bash
npm test
```

### Manual Testing via AI Assistant

Test each MCP tool:

#### 1. Get Workspaces
```
"List my Postman workspaces"
```

#### 2. Get Collections
```
"Show me all my Postman collections"
```

#### 3. Get Specific Collection
```
"Get details for collection ABC123"
```

#### 4. Run Collection
```
"Run my-api-tests.json collection"
```

## VS Code Integration

### Setup MCP Configuration

1. **Use the provided `mcp.json`:**
   ```json
   {
     "mcpServers": {
       "newman-docker": {
         "command": "docker",
         "args": [
           "run", "-i", "--rm",
           "-v", "${workspaceFolder}:/etc/newman",
           "-e", "POSTMAN_API_KEY",
           "newman-mcp-server"
         ],
         "env": {
           "POSTMAN_API_KEY": "your_key_here"
         }
       }
     }
   }
   ```

2. **Using with AI Assistants:**
   
   Once configured, your AI assistant can:
   - List your Postman collections
   - Retrieve collection details
   - Run tests automatically
   - Parse and explain test results

   Example prompts:
   - "List my Postman collections"
   - "Run the API integration tests"
   - "Show me the results of the last test run"

## CI/CD Integration

### GitHub Actions Example

```yaml
name: API Tests

on:
  push:
    branches: [ main, develop ]
  pull_request:
    branches: [ main ]

jobs:
  test:
    runs-on: ubuntu-latest
    
    steps:
      - uses: actions/checkout@v3
      
      - name: Start Newman MCP Server
        run: |
          docker-compose --profile mcp up -d
          sleep 5  # Wait for server to start
      
      - name: Run API Tests
        env:
          POSTMAN_API_KEY: ${{ secrets.POSTMAN_API_KEY }}
        run: |
          curl -X POST http://localhost:3000/call \
            -H "Content-Type: application/json" \
            -d '{
              "tool": "run_collection",
              "arguments": {
                "collection": "api-tests.json",
                "reporters": ["cli", "junit"]
              }
            }'
      
      - name: Publish Test Results
        uses: EnricoMi/publish-unit-test-result-action@v2
        if: always()
        with:
          files: |
            newman-report-*.xml
      
      - name: Stop Server
        if: always()
        run: docker-compose --profile mcp down
```

### GitLab CI Example

```yaml
test:
  image: docker:latest
  services:
    - docker:dind
  before_script:
    - docker-compose --profile mcp up -d
    - sleep 5
  script:
    - |
      docker-compose exec -T newman-mcp node -e "
        fetch('http://localhost:3000/call', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({
            tool: 'run_collection',
            arguments: {collection: 'api-tests.json'}
          })
        }).then(r => r.json()).then(console.log)
      "
  after_script:
    - docker-compose --profile mcp down
  artifacts:
    reports:
      junit: newman-report-*.xml
```

## Best Practices

### 1. API Key Security
- ✅ **DO**: Use environment variables
- ✅ **DO**: Add `.env` to `.gitignore`
- ✅ **DO**: Use secrets management in CI/CD
- ❌ **DON'T**: Hardcode API keys
- ❌ **DON'T**: Commit `.env` files

### 2. Collection Management
- ✅ Keep collections in version control
- ✅ Use meaningful collection names
- ✅ Document test purposes
- ✅ Sync important collections locally

### 3. Test Reports
- ✅ Use JUnit format for CI/CD integration
- ✅ Archive reports as artifacts
- ✅ Set up automated test result parsing
- ✅ Configure failure notifications

### 4. Performance
- ✅ Use local collections when possible (faster)
- ✅ Cache collection files
- ✅ Run tests in parallel when appropriate
- ✅ Use `bail: true` for fast feedback

### 5. Error Handling
- ✅ Check health endpoint before tests
- ✅ Implement retries for flaky tests
- ✅ Log detailed error information
- ✅ Set appropriate timeouts

## Troubleshooting

### Server Won't Start

**Problem:** Server doesn't respond

**Solutions:**
1. Check Docker image is built:
   ```bash
   docker images | grep newman-mcp-server
   ```
2. Verify MCP configuration in your IDE
3. Check IDE logs for MCP server errors
4. Test manually:
   ```bash
   echo '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{}}' | docker run -i --rm newman-mcp-server
   ```

### API Key Errors

**Problem:** "POSTMAN_API_KEY not configured" errors

**Solutions:**
1. Verify API key in `mcp.json` `env` section
2. Check the API key is valid at https://postman.co/settings/me/api-keys
3. Ensure no extra spaces or quotes around the key
4. Restart your IDE after changing `mcp.json`

### Collection Not Found

**Problem:** "Collection not found" or 404 errors

**Solutions:**
1. For Postman API:
   - Verify collection ID is correct
   - Check collection exists in workspace
   - Ensure API key has access to the collection
2. For local files:
   - Verify file exists in workspace directory
   - Check file permissions (readable)
   - Ensure filename is exact (case-sensitive)

### Tests Failing

**Problem:** Newman tests fail unexpectedly

**Solutions:**
1. Run collection manually to verify:
   ```bash
   docker-compose --profile cli run --rm newman-cli \
     newman run /etc/newman/your-collection.json
   ```
2. Check environment variables in collection
3. Verify API endpoints are accessible
4. Review test assertions
5. Check for timing issues (add delays if needed)

### Reports Not Saving

**Problem:** JUnit XML reports not appearing

**Solutions:**
1. Check volume mount:
   ```bash
   docker-compose config | grep volumes -A 5
   ```
2. Verify WORKSPACE_DIR setting
3. Check write permissions:
   ```bash
   ls -la /path/to/newman-mcp
   ```
4. Look for errors in server logs

### CORS Issues

**Problem:** CORS errors when accessing from browser

**Solution:** CORS is already enabled. If still having issues:
1. Check if request is from allowed origin
2. Verify headers are set correctly
3. Use server-side requests instead of browser

### High Memory Usage

**Problem:** Server consuming too much memory

**Solutions:**
1. Limit iteration count in tests
2. Clean up old report files
3. Set Docker memory limits:
   ```yaml
   # In docker-compose.yml
   deploy:
     resources:
       limits:
         memory: 512M
   ```

## Advanced Usage

### Running Multiple Collections Sequentially

Create a script to run multiple collections:

```javascript
const collections = [
  'auth-tests.json',
  'user-api-tests.json',
  'admin-api-tests.json'
];

for (const collection of collections) {
  const response = await fetch('http://localhost:3000/call', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({
      tool: 'run_collection',
      arguments: {collection, bail: true}
    })
  });
  
  const result = await response.json();
  console.log(`${collection}: ${result.summary.passedTests}/${result.summary.totalTests} passed`);
  
  if (result.summary.failedTests > 0) {
    process.exit(1);
  }
}
```

### Custom Reporter Configuration

Modify `src/PostmanUtils.js` to add custom reporters:

```javascript
const reporterOptions = {
  junit: {
    export: outputFile
  },
  html: {
    export: outputFile.replace('.xml', '.html')
  },
  json: {
    export: outputFile.replace('.xml', '.json')
  }
};
```

## Performance Tips

1. **Use Local Collections**: Faster than fetching from API
2. **Cache Collections**: Download once, run multiple times
3. **Parallel Execution**: Run independent tests in parallel
4. **Bail Early**: Use `bail: true` for faster feedback
5. **Optimize Tests**: Remove unnecessary delays and assertions
6. **Resource Limits**: Set appropriate Docker limits

## Support

For additional help:
- Check the main README.md
- Review server logs: `docker-compose logs -f newman-mcp`
- Open an issue on GitHub
- Check Postman API documentation: https://www.postman.com/postman/workspace/postman-public-workspace/documentation/12959542-c8142d51-e97c-46b6-bd77-52bb66712c9a

## Next Steps

1. ✅ Set up the server
2. ✅ Test all MCP tools
3. ✅ Integrate with VS Code
4. ✅ Add to CI/CD pipeline
5. ✅ Document your collections
6. ✅ Set up monitoring and alerts
