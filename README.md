# Simple Newman MCP Server

A Model Context Protocol (MCP) server for running Postman collections via Newman with full API integration.

## Features

- ✅ **stdio-based MCP Server** using JSON-RPC protocol
- ✅ **4 Core MCP Tools**:
  - `get_workspaces` - List all accessible Postman workspaces
  - `get_collections` - List collections from Postman API or local files
  - `get_collection` - Retrieve specific collection details
  - `run_collection` - Execute Newman tests with JUnit XML reports
- ✅ **Comprehensive Error Handling** with detailed error messages
- ✅ **Docker Support** with volume mounting to `/etc/newman`
- ✅ **Local & Cloud Collections** - Works with both Postman API and local JSON files
- ✅ **VS Code/AI Assistant Integration** via MCP protocol

## Quick Start

### Using Docker

1. **Build the Docker image:**
   ```bash
   docker build -t newman-mcp-server -f Dockerfile.mcp .
   ```

2. **Configure your MCP client:**
   Copy `mcp.json` to your IDE configuration directory and set your `POSTMAN_API_KEY`

3. **The server is invoked automatically by your MCP client (VS Code, etc.)**
   The Docker container runs via stdio transport when needed.

### Using Node.js Directly

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment:**
   ```bash
   cp .env.example .env
   # Edit .env and add your POSTMAN_API_KEY
   ```

3. **Configure your MCP client:**
   Use the `newman-local` configuration from `mcp.json` in your IDE

4. **The server runs on-demand via your MCP client**

## MCP Protocol

This server implements the **Model Context Protocol (MCP)** using stdio transport with JSON-RPC messaging.

### How It Works

1. **Stdio Transport**: The server communicates via stdin/stdout
2. **JSON-RPC**: All messages follow JSON-RPC 2.0 format
3. **On-Demand Execution**: Your MCP client (VS Code, etc.) starts the server when needed
4. **Tool Invocation**: AI assistants can call tools to run Postman collections

### Example JSON-RPC Messages

**Initialize:**
```json
{"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {}}
```

**List Tools:**
```json
{"jsonrpc": "2.0", "id": 2, "method": "tools/list", "params": {}}
```

**Call Tool:**
```json
{
  "jsonrpc": "2.0",
  "id": 3,
  "method": "tools/call",
  "params": {
    "name": "run_collection",
    "arguments": {
      "collection": "my-collection.json"
    }
  }
}
```

## MCP Tools

### 1. get_workspaces
Lists all Postman workspaces accessible with your API key.

**Arguments:** None

**Usage via AI Assistant:**
```
"List my Postman workspaces"
```

### 2. get_collections
Lists collections from Postman API and/or local files.

**Arguments:**
- `workspaceId` (optional): Filter by workspace
- `includeLocal` (optional, default: true): Include local collection files

**Usage via AI Assistant:**
```
"Show me all my Postman collections"
"List collections in workspace ABC123"
```

### 3. get_collection
Retrieves detailed information about a specific collection.

**Arguments:**
- `collectionId` (required): Collection UID

**Usage via AI Assistant:**
```
"Get details for collection 12345-67890-abcdef"
"Show me the API Tests collection"
```

### 4. run_collection
Executes a collection using Newman and generates test reports.

**Arguments:**
- `collection` (required): Collection UID or local filename
- `environment` (optional): Environment UID or local filename
- `reporters` (optional, default: ["cli", "junit"]): Reporter types
- `iterationCount` (optional, default: 1): Number of iterations
- `bail` (optional, default: false): Stop on first failure
- `outputFile` (optional): Custom JUnit XML output path

**Usage via AI Assistant:**
```
"Run my-api-tests.json collection"
"Execute the API integration tests with staging environment"
"Run tests and stop on first failure"
```

## Docker Configuration

### Volume Mounting
The current project workspace is mounted to `/etc/newman` in the container. This allows:
- Reading local collection files
- Writing JUnit XML test reports to your project directory
- Accessing environment files

### Building the Image
```bash
# Build the Docker image
docker build -t newman-mcp-server -f Dockerfile.mcp .
```

### The image is invoked automatically via your MCP client configuration

### Using Newman CLI Directly
```bash
# Start the CLI container
docker-compose --profile cli run --rm newman-cli

# Inside the container, run Newman commands
newman run /etc/newman/my-collection.json -r junit --reporter-junit-export /etc/newman/report.xml
```

## Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `POSTMAN_API_KEY` | Your Postman API key | Required |
| `POSTMAN_WORKSPACE_ID` | Default workspace ID | Optional |
| `MCP_PORT` | Server port | 3000 |
| `MCP_HOST` | Server host | 0.0.0.0 |
| `NODE_ENV` | Environment mode | production |
| `WORKSPACE_DIR` | Collections directory | /etc/newman |

## Testing

Test the server using the MCP protocol test client:

```bash
node src/mcpTestClient.js
```

Or test individual tools via your AI assistant once configured.

## VS Code Integration

Copy `mcp.json` or use the configuration:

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

Place this in your IDE's MCP configuration file.

## Troubleshooting

### POSTMAN_API_KEY not set
**Symptom:** Tools return "POSTMAN_API_KEY not configured"

**Solution:** 
1. Get your API key from https://postman.co/settings/me/api-keys
2. Add it to the `env` section in your `mcp.json` configuration
3. Restart your MCP client (VS Code, etc.)

### Collection not found
**Symptom:** "Failed to fetch collection" error

**Solution:**
- For Postman API: Verify the collection UID is correct
- For local files: Ensure the file is in the workspace directory
- Check file permissions

### Reports not being saved
**Symptom:** JUnit XML reports not appearing in workspace

**Solution:**
- Verify volume mount in docker-compose.yml
- Check WORKSPACE_DIR environment variable
- Ensure write permissions on the directory

## Architecture

```
newman-mcp/
├── src/
│   ├── server.js           # Main MCP server
│   ├── PostmanUtils.js     # Postman API & Newman integration
│   └── mcpTestClient.js    # Test client
├── docker-compose.yml      # Docker orchestration
├── Dockerfile.mcp          # MCP server container
├── package.json            # Node dependencies
└── .env                    # Environment configuration
```

## Security Considerations

1. **API Key Protection**: Never commit API keys in `mcp.json` - use environment variables
2. **stdio Transport**: Server only communicates via stdin/stdout, no network exposure
3. **Docker Isolation**: Running in Docker provides additional security layer
4. **Validation**: All inputs are validated before execution
5. **Error Handling**: Sensitive information is not leaked in error messages

## License

MIT

## Contributing

Contributions welcome! Please open an issue or submit a pull request.

## Support

For issues and questions, please open an issue on GitHub.
