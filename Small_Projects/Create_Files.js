const fs = require("fs");
const path = require("path");
const readline = require("readline");

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

const configFile = path.join(__dirname, "config.json");

let folderPath = "";

if (fs.existsSync(configFile)) {
    const config = JSON.parse(fs.readFileSync(configFile, "utf8"));
    folderPath = config.folderPath;
}

function askFolder() {
    rl.question("Folder path enter karo: ", (input) => {
        folderPath = input.trim().replace(/^"|"$/g, "");

        if (!fs.existsSync(folderPath) ||
            !fs.statSync(folderPath).isDirectory()) {
            console.log("Invalid folder path!");
            askFolder();
            return;
        }

        fs.writeFileSync(
            configFile,
            JSON.stringify({ folderPath }, null, 2)
        );

        askCount();
    });
}

function askCount() {
    console.log("\nCurrent Folder:", folderPath);

    rl.question("Kitni files? (folder change: change): ", (input) => {

        if (input.trim().toLowerCase() === "change") {
            askFolder();
            return;
        }

        const count = Number(input);

        if (!Number.isInteger(count) || count <= 0 || count > 1000) {
            console.log("1 se 1000 tak number enter karo!");
            askCount();
            return;
        }

        for (let i = 1; i <= count; i++) {
            const fileName = `A${i}.js`;
            const fullPath = path.join(folderPath, fileName);

            if (!fs.existsSync(fullPath)) {
                fs.writeFileSync(fullPath, "");
                console.log(`${fileName} created`);
            } else {
                console.log(`${fileName} already exists`);
            }
        }

        console.log("\nDone!");
        rl.close();
    });
}

if (folderPath && fs.existsSync(folderPath)) {
    askCount();
} else {
    askFolder();
}