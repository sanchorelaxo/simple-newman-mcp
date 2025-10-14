# Quick Start Guide

Get your Newman MCP server running in 5 minutes!

## 1️⃣ Get Your Postman API Key

1. Go to https://postman.co/settings/me/api-keys
2. Click "Generate API Key"
3. Copy the key

## 2️⃣ Build the Server

### Option A: Docker (Recommended)

```bash
docker build -t newman-mcp-server -f Dockerfile.mcp .
```

### Option B: Node.js

```bash
npm install
```

## 3️⃣ Configure Your IDE

Copy and edit `mcp.json`:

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
        "POSTMAN_API_KEY": "PMAK-your-key-here"
      }
    }
  }
}
```

Place this in your IDE's MCP configuration file.

## 4️⃣ Test It

**Via your AI assistant:**
```
"List my Postman collections"
```

**Or use the test client:**
```bash
node src/mcpTestClient.js
```

## 5️⃣ Use It via AI Assistant

### Get Your Collections

```
"Show me all my Postman collections"
```

### Run a Collection

```
"Run my-api-tests.json collection"
"Execute the integration tests with staging environment"
```

## 🎯 Next Steps

- **Add Collections**: Place `.json` collection files in the project directory
- **VS Code Integration**: Copy `mcp.json.example` to `.vscode/mcp.json`
- **CI/CD**: See `MCP_SETUP.md` for GitHub Actions/GitLab CI examples
- **Documentation**: Read `README.md` and `MCP_SETUP.md` for full details

## 🆘 Need Help?

**Server won't start?**
- Verify Docker image is built
- Check IDE MCP configuration
- Look at IDE logs for MCP server output

**API key errors?**
- Verify the key in `.env` is correct
- No spaces or quotes around the key
- Key has proper permissions

**Can't find collections?**
- For local: Add `.json` files to project directory
- For API: Check collection exists in Postman
- Verify API key has access to workspace

## 📚 Documentation

- **README.md** - Full feature documentation
- **MCP_SETUP.md** - Detailed setup and configuration guide
- **spec.md** - Original specification

## 🚀 Ready to Go!

Your Newman MCP server is ready to:
- ✅ List Postman workspaces and collections
- ✅ Run Newman tests via MCP protocol
- ✅ Generate JUnit XML reports
- ✅ Integrate with VS Code AI assistants
- ✅ Work on-demand via stdio transport

Happy testing! 🎉
