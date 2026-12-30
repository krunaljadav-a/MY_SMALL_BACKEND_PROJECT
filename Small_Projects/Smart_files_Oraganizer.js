const fs = require("fs");
const path = require("path");
const readline = require("readline");

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

function ask(question) {
  return new Promise((resolve) => rl.question(question, resolve));
}

const categories = {
  PPT: [".ppt", ".pptx"],
  PDF: [".pdf"],
  TEXT_FILES: [".txt", ".md"],
  IMAGES: [".jpg", ".jpeg", ".png", ".gif", ".webp"],
  VIDEOS: [".mp4", ".mkv", ".mov"],
  AUDIO: [".mp3", ".wav"],
  CODE: [
    ".js",
    ".jsx",
    ".ts",
    ".tsx",
    ".py",
    ".java",
    ".c",
    ".cpp",
    ".html",
    ".css",
    ".php",
    ".sql",
  ],
  ARCHIVES: [".zip", ".rar", ".7z"],
};

const protectedNames = new Set([
  ".git",
  ".github",
  "node_modules",
  ".venv",
  "venv",
  "dist",
  "build",
]);

const categoryNames = new Set([...Object.keys(categories), "LABS", "OTHERS"]);

function isLabFile(name) {
  return /^[ABC]\d+\.js$/i.test(name) || /^lab[-_ ]?\d+/i.test(name);
}

function getCategory(filename) {
  const ext = path.extname(filename).toLowerCase();

  if (isLabFile(filename)) {
    return "LABS";
  }

  for (const [category, extensions] of Object.entries(categories)) {
    if (extensions.includes(ext)) {
      return category;
    }
  }

  return "OTHERS";
}

function getFolderCategory(name) {
  if (/^labs?([ _-]?\d+)?$/i.test(name)) {
    return "LABS";
  }

  if (/^(ppt|slides|presentations?)$/i.test(name)) {
    return "PPT";
  }

  if (/^(code|projects?|small_projects|practice|practise)$/i.test(name)) {
    return "CODE";
  }

  if (/^(notes|text|text_files)$/i.test(name)) {
    return "TEXT_FILES";
  }

  return null;
}

function getUniquePath(destination) {
  if (!fs.existsSync(destination)) {
    return destination;
  }

  const folder = path.dirname(destination);
  const ext = path.extname(destination);
  const name = path.basename(destination, ext);

  let count = 1;
  let newPath;

  do {
    newPath = path.join(folder, `${name}_${count}${ext}`);
    count++;
  } while (fs.existsSync(newPath));

  return newPath;
}
function scanFolder(folderPath) {
  const plan = [];

  function scan(currentFolder) {
    const entries = fs.readdirSync(currentFolder, {
      withFileTypes: true,
    });

    for (const entry of entries) {
      const source = path.join(currentFolder, entry.name);

      if (entry.isSymbolicLink()) continue;

      if (protectedNames.has(entry.name.toLowerCase())) {
        continue;
      }

      if (path.resolve(source) === path.resolve(__filename)) {
        continue;
      }

      if (entry.isDirectory()) {
        // Existing category folders skip
        if (categoryNames.has(entry.name.toUpperCase())) {
          continue;
        }

        // Subfolders ke andar scan karo
        scan(source);
        continue;
      }

      if (!entry.isFile()) continue;

      if (
        ["package.json", "package-lock.json", ".gitignore"].includes(
          entry.name.toLowerCase(),
        )
      ) {
        continue;
      }

      const category = getCategory(entry.name);

      const destination = path.join(currentFolder, category, entry.name);

      plan.push({
        source,
        destination,
        category,
        name: entry.name,
      });
    }
  }

  scan(folderPath);
  return plan;
}

async function organize() {
  console.log("\n===== SMART FILE ORGANIZER =====\n");

  const input = await ask("Folder path enter karo: ");

  const folderPath = path.resolve(input.trim().replace(/^["']|["']$/g, ""));

  if (!fs.existsSync(folderPath) || !fs.statSync(folderPath).isDirectory()) {
    console.log("Invalid folder path!");
    return;
  }

  const plan = scanFolder(folderPath);

  if (plan.length === 0) {
    console.log("Organize karne ke liye files nahi mili.");
    return;
  }

  console.log("\n----- ORGANIZATION PREVIEW -----\n");

  for (const item of plan) {
    console.log(`${item.name}  ->  ${item.category}/`);
  }

  console.log(`\nTotal items: ${plan.length}`);

  const confirm = await ask("\nFiles organize karni hain? (yes/no): ");

  if (confirm.trim().toLowerCase() !== "yes") {
    console.log("Cancelled. No changes made.");
    return;
  }

  let moved = 0;
  let failed = 0;

  for (const item of plan) {
    try {
      const targetFolder = path.dirname(item.destination);

      fs.mkdirSync(targetFolder, {
        recursive: true,
      });

      const finalPath = getUniquePath(item.destination);

      fs.renameSync(item.source, finalPath);

      console.log(`Moved: ${item.name}`);
      moved++;
    } catch (error) {
      console.log(`Failed: ${item.name} - ${error.message}`);
      failed++;
    }
  }

  console.log("\n===== COMPLETED =====");
  console.log("Moved:", moved);
  console.log("Failed:", failed);
  console.log("No files intentionally deleted.");
}

organize()
  .catch((error) => console.error("Error:", error.message))
  .finally(() => rl.close());
