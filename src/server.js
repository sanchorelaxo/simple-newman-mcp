import dotenv from 'dotenv';
import { PostmanUtils } from './PostmanUtils.js';
import readline from 'readline';

dotenv.config();

const POSTMAN_API_KEY = process.env.POSTMAN_API_KEY;
const WORKSPACE_DIR = process.env.WORKSPACE_DIR || '/etc/newman';

// Initialize PostmanUtils (always create it, API key only needed for Postman API features)
const postmanUtils = new PostmanUtils(POSTMAN_API_KEY, WORKSPACE_DIR);
if (!POSTMAN_API_KEY) {
  logError('⚠️  POSTMAN_API_KEY not set - Postman API features will be disabled');
}

// Logging to stderr (not stdout, which is reserved for MCP protocol)
function logError(message) {
  console.error(`[${new Date().toISOString()}] ${message}`);
}

function logInfo(message) {
  if (process.env.MCP_DEBUG === 'true') {
    console.error(`[${new Date().toISOString()}] ${message}`);
  }
}

/**
 * MCP Tool Definitions
 */
const TOOLS = [
  {
    name: 'get_workspaces',
    description: 'List all accessible Postman workspaces',
    inputSchema: {
      type: 'object',
      properties: {},
      required: []
    }
  },
  {
    name: 'get_collections',
    description: 'List all Postman collections in a workspace or all collections. Also lists local collection files.',
    inputSchema: {
      type: 'object',
      properties: {
        workspaceId: {
          type: 'string',
          description: 'Optional workspace ID to filter collections'
        },
        includeLocal: {
          type: 'boolean',
          description: 'Include local collection files from workspace directory',
          default: true
        }
      },
      required: []
    }
  },
  {
    name: 'get_collection',
    description: 'Retrieve detailed information about a specific Postman collection',
    inputSchema: {
      type: 'object',
      properties: {
        collectionId: {
          type: 'string',
          description: 'The UID of the collection to retrieve'
        }
      },
      required: ['collectionId']
    }
  },
  {
    name: 'run_collection',
    description: 'Execute a Postman collection using Newman and generate test reports. Saves JUnit XML report to workspace directory.',
    inputSchema: {
      type: 'object',
      properties: {
        collection: {
          type: 'string',
          description: 'Collection UID or local filename (e.g., "my-collection.json")'
        },
        environment: {
          type: 'string',
          description: 'Optional environment UID or local filename'
        },
        reporters: {
          type: 'array',
          items: { type: 'string' },
          description: 'Array of reporters to use (e.g., ["cli", "junit"])',
          default: ['cli', 'junit']
        },
        iterationCount: {
          type: 'number',
          description: 'Number of iterations to run',
          default: 1
        },
        bail: {
          type: 'boolean',
          description: 'Stop on first test failure',
          default: false
        },
        outputFile: {
          type: 'string',
          description: 'Custom output file path for JUnit report (relative to workspace)'
        }
      },
      required: ['collection']
    }
  }
];

/**
 * Execute a tool
 */
async function executeTool(toolName, args = {}) {
  logInfo(`Executing tool: ${toolName}`);

  try {
    switch (toolName) {
      case 'get_workspaces':
        if (!POSTMAN_API_KEY) {
          throw new Error('POSTMAN_API_KEY not configured');
        }
        return await postmanUtils.getWorkspaces();

      case 'get_collections': {
        const includeLocal = args.includeLocal !== false;
        let apiCollections = { collections: [] };
        let localCollections = { collections: [] };

        // Get API collections (requires API key)
        if (POSTMAN_API_KEY) {
          apiCollections = await postmanUtils.getCollections(args.workspaceId);
        }
        
        // Get local collections if requested
        if (includeLocal) {
          localCollections = await postmanUtils.getLocalCollections();
        }

        return {
          success: true,
          apiCollections: apiCollections.collections || [],
          localCollections: localCollections.collections || [],
          total: (apiCollections.collections?.length || 0) + (localCollections.collections?.length || 0)
        };
      }

      case 'get_collection':
        if (!POSTMAN_API_KEY) {
          throw new Error('POSTMAN_API_KEY not configured');
        }
        
        if (!args.collectionId) {
          throw new Error('Missing required argument: collectionId');
        }
        
        return await postmanUtils.getCollection(args.collectionId);

      case 'run_collection': {
        if (!args.collection) {
          throw new Error('Missing required argument: collection');
        }

        // Only check for API key if collection is a UID (not a local file)
        const isLocalFile = args.collection.endsWith('.json');
        if (!isLocalFile && !POSTMAN_API_KEY) {
          throw new Error('POSTMAN_API_KEY required to run collections by UID. Use a local .json file instead.');
        }

        const runOptions = {
          environment: args.environment,
          reporters: args.reporters || ['cli', 'junit'],
          iterationCount: args.iterationCount || 1,
          bail: args.bail || false,
          outputFile: args.outputFile
        };

        return await postmanUtils.runCollection(args.collection, runOptions);
      }

      default:
        throw new Error(`Unknown tool: ${toolName}`);
    }
  } catch (error) {
    logError(`Tool execution error: ${error.message}`);
    return {
      success: false,
      error: error.message
    };
  }
}

/**
 * Send JSON-RPC response
 */
function sendResponse(id, result, error = null) {
  const response = {
    jsonrpc: '2.0',
    id
  };

  if (error) {
    response.error = {
      code: -32603,
      message: error.message || 'Internal error',
      data: error.data
    };
  } else {
    response.result = result;
  }

  console.log(JSON.stringify(response));
}

/**
 * Handle JSON-RPC request
 */
async function handleRequest(request) {
  const { id, method, params } = request;

  logInfo(`Received request: ${method}`);

  try {
    switch (method) {
      case 'initialize':
        sendResponse(id, {
          protocolVersion: '2024-11-05',
          serverInfo: {
            name: 'newman-mcp-server',
            version: '1.0.0'
          },
          capabilities: {
            tools: {}
          }
        });
        break;

      case 'tools/list':
        sendResponse(id, {
          tools: TOOLS
        });
        break;

      case 'tools/call': {
        const { name: toolName, arguments: toolArgs } = params;
        
        if (!toolName) {
          sendResponse(id, null, {
            message: 'Missing tool name'
          });
          return;
        }

        const result = await executeTool(toolName, toolArgs || {});
        sendResponse(id, {
          content: [{
            type: 'text',
            text: JSON.stringify(result, null, 2)
          }]
        });
        break;
      }

      case 'ping':
        sendResponse(id, {});
        break;

      default:
        sendResponse(id, null, {
          message: `Unknown method: ${method}`
        });
    }
  } catch (error) {
    logError(`Request handling error: ${error.message}`);
    sendResponse(id, null, {
      message: error.message,
      data: { stack: error.stack }
    });
  }
}

/**
 * Main server loop - stdio transport
 */
function startServer() {
  logError('Newman MCP Server starting...');
  logError(`Workspace: ${WORKSPACE_DIR}`);
  logError(`Postman API: ${POSTMAN_API_KEY ? 'Enabled' : 'Disabled'}`);

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    terminal: false
  });

  rl.on('line', async (line) => {
    try {
      const request = JSON.parse(line);
      await handleRequest(request);
    } catch (error) {
      logError(`Failed to parse request: ${error.message}`);
      sendResponse(null, null, {
        message: 'Invalid JSON-RPC request',
        data: { error: error.message }
      });
    }
  });

  rl.on('close', () => {
    logError('MCP Server shutting down...');
    process.exit(0);
  });
}

// Graceful shutdown
process.on('SIGTERM', () => {
  logError('SIGTERM received, shutting down gracefully...');
  process.exit(0);
});

process.on('SIGINT', () => {
  logError('SIGINT received, shutting down gracefully...');
  process.exit(0);
});

// Start the server
startServer();
