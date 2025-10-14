#!/usr/bin/env node

/**
 * MCP Test Client
 * Tests all available MCP tools to verify functionality via stdio protocol
 */

import { spawn } from 'child_process';
import readline from 'readline';

const SERVER_COMMAND = process.env.MCP_SERVER_COMMAND || 'node';
const SERVER_ARGS = process.env.MCP_SERVER_ARGS ? process.env.MCP_SERVER_ARGS.split(' ') : ['src/server.js'];

let serverProcess;
let requestId = 0;

// Color codes for terminal output
const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m'
};

/**
 * Start the MCP server process
 */
function startServer() {
  serverProcess = spawn(SERVER_COMMAND, SERVER_ARGS, {
    stdio: ['pipe', 'pipe', 'pipe']
  });

  const rl = readline.createInterface({
    input: serverProcess.stdout,
    terminal: false
  });

  serverProcess.stderr.on('data', (data) => {
    // Server logs go to stderr
    if (process.env.MCP_DEBUG === 'true') {
      console.error(`[Server] ${data.toString().trim()}`);
    }
  });

  return rl;
}

/**
 * Send JSON-RPC request to server
 */
async function sendRequest(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++requestId;
    const request = {
      jsonrpc: '2.0',
      id,
      method,
      params
    };

    const timeout = setTimeout(() => {
      reject(new Error('Request timeout'));
    }, 30000);

    const responseHandler = (line) => {
      try {
        const response = JSON.parse(line);
        if (response.id === id) {
          clearTimeout(timeout);
          serverProcess.stdout.removeListener('line', responseHandler);
          
          if (response.error) {
            reject(new Error(response.error.message || 'Server error'));
          } else {
            resolve(response.result);
          }
        }
      } catch (err) {
        // Ignore parse errors, wait for next line
      }
    };

    const rl = readline.createInterface({
      input: serverProcess.stdout,
      terminal: false
    });

    rl.on('line', responseHandler);

    serverProcess.stdin.write(JSON.stringify(request) + '\n');
  });
}

/**
 * Make a tool request to the MCP server
 */
async function mcpRequest(tool, args = {}) {
  const result = await sendRequest('tools/call', {
    name: tool,
    arguments: args
  });

  // Extract the text content from MCP response
  if (result.content && result.content[0]) {
    return JSON.parse(result.content[0].text);
  }
  
  return result;
}

/**
 * Print colored output
 */
function log(message, color = 'reset') {
  console.log(`${colors[color]}${message}${colors.reset}`);
}

/**
 * Print test header
 */
function printHeader(title) {
  console.log('\n' + '='.repeat(60));
  log(title, 'bright');
  console.log('='.repeat(60));
}

/**
 * Print test result
 */
function printResult(testName, success, details = '') {
  const icon = success ? '✓' : '✗';
  const color = success ? 'green' : 'red';
  log(`${icon} ${testName}`, color);
  if (details) {
    console.log(`  ${details}`);
  }
}

/**
 * Test initialize
 */
async function testInitialize() {
  printHeader('Testing Initialize');
  
  try {
    const result = await sendRequest('initialize', {});
    
    printResult('Initialize', true, JSON.stringify(result, null, 2));
    
    if (result.serverInfo) {
      log(`  Server: ${result.serverInfo.name} v${result.serverInfo.version}`, 'cyan');
    }
    
    return true;
  } catch (error) {
    printResult('Initialize', false, error.message);
    return false;
  }
}

/**
 * Test list tools
 */
async function testListTools() {
  printHeader('Testing List Tools');
  
  try {
    const result = await sendRequest('tools/list', {});
    
    printResult('List tools', true);
    
    if (result.tools) {
      log(`  Found ${result.tools.length} tools:`, 'cyan');
      result.tools.forEach(tool => {
        console.log(`    - ${tool.name}: ${tool.description}`);
      });
    }
    
    return true;
  } catch (error) {
    printResult('List tools', false, error.message);
    return false;
  }
}

/**
 * Test get_workspaces tool
 */
async function testGetWorkspaces() {
  printHeader('Testing get_workspaces Tool');
  
  try {
    const result = await mcpRequest('get_workspaces');
    
    printResult('Get workspaces', result.success);
    
    if (result.success && result.workspaces) {
      log(`  Found ${result.workspaces.length} workspace(s):`, 'cyan');
      result.workspaces.forEach(ws => {
        console.log(`    - ${ws.name} (${ws.id})`);
      });
      return result.workspaces;
    } else if (result.error) {
      log(`  Error: ${result.error}`, 'red');
    }
    
    return result.success ? [] : null;
  } catch (error) {
    printResult('Get workspaces', false, error.message);
    return null;
  }
}

/**
 * Test get_collections tool
 */
async function testGetCollections(workspaceId = null) {
  printHeader('Testing get_collections Tool');
  
  try {
    const args = workspaceId ? { workspaceId, includeLocal: true } : { includeLocal: true };
    const result = await mcpRequest('get_collections', args);
    
    printResult('Get collections', result.success);
    
    if (result.success) {
      log(`  Total collections: ${result.total}`, 'cyan');
      
      if (result.apiCollections && result.apiCollections.length > 0) {
        log(`  API Collections (${result.apiCollections.length}):`, 'cyan');
        result.apiCollections.slice(0, 5).forEach(col => {
          console.log(`    - ${col.name} (${col.uid})`);
        });
        if (result.apiCollections.length > 5) {
          console.log(`    ... and ${result.apiCollections.length - 5} more`);
        }
      }
      
      if (result.localCollections && result.localCollections.length > 0) {
        log(`  Local Collections (${result.localCollections.length}):`, 'cyan');
        result.localCollections.forEach(col => {
          console.log(`    - ${col.name} (${col.file})`);
        });
      } else {
        log('  No local collections found', 'yellow');
        log('  Tip: Add .json collection files to the workspace directory', 'yellow');
      }
      
      return {
        apiCollections: result.apiCollections || [],
        localCollections: result.localCollections || []
      };
    } else if (result.error) {
      log(`  Error: ${result.error}`, 'red');
    }
    
    return null;
  } catch (error) {
    printResult('Get collections', false, error.message);
    return null;
  }
}

/**
 * Test get_collection tool
 */
async function testGetCollection(collectionId) {
  printHeader('Testing get_collection Tool');
  
  if (!collectionId) {
    log('Skipping - no collection ID provided', 'yellow');
    return null;
  }
  
  try {
    const result = await mcpRequest('get_collection', { collectionId });
    
    printResult('Get collection', result.success);
    
    if (result.success && result.collection) {
      const col = result.collection;
      console.log(`  Name: ${col.info.name}`);
      console.log(`  Description: ${col.info.description || 'N/A'}`);
      console.log(`  Requests: ${col.item?.length || 0}`);
      return col;
    } else if (result.error) {
      log(`  Error: ${result.error}`, 'red');
    }
    
    return null;
  } catch (error) {
    printResult('Get collection', false, error.message);
    return null;
  }
}

/**
 * Test run_collection tool
 */
async function testRunCollection(collection) {
  printHeader('Testing run_collection Tool');
  
  if (!collection) {
    log('Skipping - no collection provided', 'yellow');
    return null;
  }
  
  try {
    log(`Running collection: ${collection}`, 'cyan');
    
    const result = await mcpRequest('run_collection', {
      collection,
      reporters: ['cli', 'junit'],
      iterationCount: 1,
      bail: false
    });
    
    printResult('Run collection', result.success);
    
    if (result.success && result.summary) {
      const s = result.summary;
      console.log(`  Total Tests: ${s.totalTests}`);
      log(`  Passed: ${s.passedTests}`, s.passedTests > 0 ? 'green' : 'reset');
      log(`  Failed: ${s.failedTests}`, s.failedTests > 0 ? 'red' : 'reset');
      
      if (result.reportFile) {
        log(`  Report saved: ${result.reportFile}`, 'cyan');
      }
      
      if (s.failures && s.failures.length > 0) {
        log(`  Failures:`, 'red');
        s.failures.forEach(f => {
          console.log(`    - ${f.error.message}`);
        });
      }
      
      return result;
    } else if (result.error) {
      log(`  Error: ${result.error}`, 'red');
    }
    
    return null;
  } catch (error) {
    printResult('Run collection', false, error.message);
    return null;
  }
}

/**
 * Main test suite
 */
async function runTests() {
  console.log('\n');
  log('╔═══════════════════════════════════════════════════════════╗', 'bright');
  log('║           Newman MCP Server - Test Suite                 ║', 'bright');
  log('╚═══════════════════════════════════════════════════════════╝', 'bright');
  log(`\nServer Command: ${SERVER_COMMAND} ${SERVER_ARGS.join(' ')}\n`, 'cyan');
  
  const results = {
    passed: 0,
    failed: 0
  };

  // Start server
  log('Starting MCP server...', 'cyan');
  startServer();
  
  // Wait a bit for server to start
  await new Promise(resolve => setTimeout(resolve, 1000));
  
  // Test 1: Initialize
  const initOk = await testInitialize();
  if (initOk) results.passed++; else results.failed++;
  
  if (!initOk) {
    log('\n❌ Server initialization failed. Aborting tests.', 'red');
    serverProcess.kill();
    process.exit(1);
  }
  
  // Test 2: List tools
  const toolsOk = await testListTools();
  if (toolsOk) results.passed++; else results.failed++;
  
  // Test 3: Get workspaces
  const workspaces = await testGetWorkspaces();
  if (workspaces !== null) results.passed++; else results.failed++;
  
  // Test 4: Get collections
  const collections = await testGetCollections();
  if (collections !== null) results.passed++; else results.failed++;
  
  // Test 5: Get specific collection (if available)
  let testCollectionId = null;
  if (collections && collections.apiCollections.length > 0) {
    testCollectionId = collections.apiCollections[0].uid;
  }
  
  const collection = await testGetCollection(testCollectionId);
  if (testCollectionId) {
    if (collection !== null) results.passed++; else results.failed++;
  } else {
    log('\nℹ️  Skipped get_collection test - no collections available', 'yellow');
  }
  
  // Test 6: Run collection (if local collection available)
  let testCollection = null;
  if (collections && collections.localCollections.length > 0) {
    testCollection = collections.localCollections[0].file;
  } else if (collections && collections.apiCollections.length > 0) {
    testCollection = collections.apiCollections[0].uid;
  }
  
  if (testCollection) {
    const runResult = await testRunCollection(testCollection);
    if (runResult !== null) results.passed++; else results.failed++;
  } else {
    log('\nℹ️  Skipped run_collection test - no collections available', 'yellow');
    log('    Add a .json collection file to test this feature', 'yellow');
  }
  
  // Print summary
  printHeader('Test Summary');
  log(`Passed: ${results.passed}`, 'green');
  log(`Failed: ${results.failed}`, results.failed > 0 ? 'red' : 'reset');
  
  const totalTests = results.passed + results.failed;
  const successRate = totalTests > 0 ? ((results.passed / totalTests) * 100).toFixed(1) : 0;
  log(`Success Rate: ${successRate}%\n`, successRate >= 80 ? 'green' : 'yellow');
  
  // Cleanup
  serverProcess.kill();
  
  if (results.failed > 0) {
    log('❌ Some tests failed. Please check the errors above.', 'red');
    process.exit(1);
  } else {
    log('✅ All tests passed!', 'green');
    log('\nNext steps:', 'cyan');
    log('  1. Add some Postman collections to test', 'reset');
    log('  2. Configure your IDE with mcp.json', 'reset');
    log('  3. Integrate with your AI assistant', 'reset');
    process.exit(0);
  }
}

// Run the test suite
runTests().catch(error => {
  console.error('\n❌ Fatal error:', error);
  if (serverProcess) {
    serverProcess.kill();
  }
  process.exit(1);
});
