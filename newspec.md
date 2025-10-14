    "docker": {
        "command": "docker",
        "args": [
            "run",
            "-i",
            "--rm",
            "-e",
            "POSTMAN_API_KEY",
            "postman/newman:6-ubuntu"
        ],
        "env": {
            "POSTMAN_API_KEY": "sample_key"
        }
    }