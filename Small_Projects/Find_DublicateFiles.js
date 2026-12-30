const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const readline = require("readline");

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

const ask = (question) =>
  new Promise((resolve) => rl.question(question, resolve));

const categories = {
  Images: [".jpg", ".jpeg", ".png", ".gif", ".webp", ".svg"],
  Videos: [".mp4", ".mkv", ".avi", ".mov"],
  Audio: [".mp3", ".wav", ".flac", ".m4a"],
  Documents: [".pdf", ".doc", ".docx", ".txt", ".xlsx", ".pptx"],
  Code: [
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
  ],
  Archives: [".zip", ".rar", ".7z"],
};

const configFile = path.join(__dirname, "organizer-config.json");

let folderPath = "";

function getCategory(filename) {
  const ext = path.extname(filename).toLowerCase();

  for (const [category, extensions] of Object.entries(categories)) {
    if (extensions.includes(ext)) {
      return category;
    }
  }

  return "Others";
}

function uniquePath(folder, filename) {
  const ext = path.extname(filename);
  const name = path.basename(filename, ext);

  let destination = path.join(folder, filename);
  let count = 1;

  while (fs.existsSync(destination)) {
    destination = path.join(folder, `${name}_${count}${ext}`);
    count++;
  }

  return destination;
}

function hashFile(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash("sha256");
    const stream = fs.createReadStream(filePath);

    stream.on("data", (chunk) => hash.update(chunk));
    stream.on("end", () => resolve(hash.digest("hex")));
    stream.on("error", reject);
  });
}

function getFiles() {
  return fs
    .readdirSync(folderPath, { withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => entry.name)
    .filter((name) => {
      const fullPath = path.join(folderPath, name);
      return fullPath !== path.resolve(__filename);
    });
}

async function selectFolder() {
  while (true) {
    const input = await ask("Folder path enter karo: ");
    const selected = input.trim().replace(/^["']|["']$/g, "");

    if (!selected) {
      console.log("Folder path empty nahi ho sakta.");
      continue;
    }

    const resolved = path.resolve(selected);

    if (!fs.existsSync(resolved) || !fs.statSync(resolved).isDirectory()) {
      console.log("Invalid folder path!");
      continue;
    }

    folderPath = resolved;

    fs.writeFileSync(configFile, JSON.stringify({ folderPath }, null, 2));

    console.log("Folder saved successfully!");
    return;
  }
}

async function loadFolder() {
  if (fs.existsSync(configFile)) {
    try {
      const config = JSON.parse(fs.readFileSync(configFile, "utf8"));

      if (
        config.folderPath &&
        fs.existsSync(config.folderPath) &&
        fs.statSync(config.folderPath).isDirectory()
      ) {
        folderPath = config.folderPath;
        return;
      }
    } catch (error) {
      console.log("Saved configuration invalid hai.");
    }
  }

  await selectFolder();
}

async function organizeFiles() {
  const files = getFiles();

  if (files.length === 0) {
    console.log("No files found!");
    return;
  }

  console.log("\n--- ORGANIZATION PREVIEW ---");

  for (const filename of files) {
    console.log(`${filename} -> ${getCategory(filename)}`);
  }

  const answer = await ask("\nOrganize files? (yes/no): ");

  if (answer.trim().toLowerCase() !== "yes") {
    console.log("Cancelled.");
    return;
  }

  const outputFolder = path.join(folderPath, "Organized_Files");
  fs.mkdirSync(outputFolder, { recursive: true });

  for (const filename of files) {
    try {
      const source = path.join(folderPath, filename);
      const category = getCategory(filename);
      const categoryFolder = path.join(outputFolder, category);

      fs.mkdirSync(categoryFolder, { recursive: true });

      const destination = uniquePath(categoryFolder, filename);

      fs.copyFileSync(source, destination, fs.constants.COPYFILE_EXCL);

      console.log(`Copied: ${filename} -> ${category}`);
    } catch (error) {
      console.log(`Failed: ${filename} - ${error.message}`);
    }
  }

  console.log("\nOrganization completed!");
  console.log("Original files untouched.");
}

async function findDuplicates() {
  const files = getFiles();
  const hashes = new Map();
  const duplicates = [];

  console.log("\nScanning duplicate files...\n");

  for (const filename of files) {
    try {
      const fullPath = path.join(folderPath, filename);
      const hash = await hashFile(fullPath);

      if (hashes.has(hash)) {
        duplicates.push({
          original: hashes.get(hash),
          duplicate: filename,
        });
      } else {
        hashes.set(hash, filename);
      }
    } catch (error) {
      console.log(`Skipped ${filename}: ${error.message}`);
    }
  }

  if (duplicates.length === 0) {
    console.log("No duplicates found!");
    return [];
  }

  console.log("--- DUPLICATES FOUND ---");

  duplicates.forEach((item, index) => {
    console.log(`${index + 1}. ${item.duplicate} = ${item.original}`);
  });

  console.log(`\nTotal duplicates: ${duplicates.length}`);

  return duplicates;
}

async function removeDuplicates() {
  const duplicates = await findDuplicates();

  if (duplicates.length === 0) return;

  const answer = await ask("\nMove duplicates to quarantine? (yes/no): ");

  if (answer.trim().toLowerCase() !== "yes") {
    console.log("Cancelled. No changes made.");
    return;
  }

  const quarantineFolder = path.join(folderPath, "Duplicates_Quarantine");

  fs.mkdirSync(quarantineFolder, { recursive: true });

  const manifestPath = path.join(quarantineFolder, "restore-manifest.json");

  let manifest = [];

  if (fs.existsSync(manifestPath)) {
    try {
      manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
      if (!Array.isArray(manifest)) manifest = [];
    } catch {
      console.log("Manifest invalid hai. Removal cancelled.");
      return;
    }
  }

  for (const item of duplicates) {
    try {
      const source = path.join(folderPath, item.duplicate);
      const destination = uniquePath(quarantineFolder, item.duplicate);

      fs.renameSync(source, destination);

      manifest.push({
        originalPath: source,
        quarantinePath: destination,
      });

      fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));

      console.log(`Quarantined: ${item.duplicate}`);
    } catch (error) {
      console.log(`Failed: ${item.duplicate} - ${error.message}`);
    }
  }

  console.log("\nDuplicate removal completed!");
  console.log("Files quarantine mein safe hain.");
}

async function restoreDuplicates() {
  const quarantineFolder = path.join(folderPath, "Duplicates_Quarantine");

  const manifestPath = path.join(quarantineFolder, "restore-manifest.json");

  if (!fs.existsSync(manifestPath)) {
    console.log("No restore data found!");
    return;
  }

  let manifest;

  try {
    manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));

    if (!Array.isArray(manifest)) {
      throw new Error("Invalid manifest");
    }
  } catch {
    console.log("Restore manifest invalid hai.");
    return;
  }

  if (manifest.length === 0) {
    console.log("Nothing to restore.");
    return;
  }

  console.log(`\n${manifest.length} files available to restore.`);

  const answer = await ask("Restore all quarantined files? (yes/no): ");

  if (answer.trim().toLowerCase() !== "yes") {
    console.log("Cancelled.");
    return;
  }

  const remaining = [];

  for (const item of manifest) {
    try {
      if (!fs.existsSync(item.quarantinePath)) {
        console.log(`Missing: ${item.quarantinePath}`);
        remaining.push(item);
        continue;
      }

      const originalFolder = path.dirname(item.originalPath);
      fs.mkdirSync(originalFolder, { recursive: true });

      const destination = uniquePath(
        originalFolder,
        path.basename(item.originalPath),
      );

      fs.renameSync(item.quarantinePath, destination);

      console.log(`Restored: ${path.basename(destination)}`);
    } catch (error) {
      console.log(`Restore failed: ${error.message}`);
      remaining.push(item);
    }
  }

  fs.writeFileSync(manifestPath, JSON.stringify(remaining, null, 2));

  console.log("\nRestore operation completed!");
}

async function main() {
  await loadFolder();

  while (true) {
    console.log("\n========== SMART FILE ORGANIZER ==========");
    console.log("Current Folder:", folderPath);
    console.log("1. Organize Files");
    console.log("2. Find Duplicate Files");
    console.log("3. Remove Duplicates (Quarantine)");
    console.log("4. Restore Duplicates");
    console.log("5. Change Folder");
    console.log("6. Exit");

    const choice = (await ask("\nEnter choice: ")).trim();

    try {
      switch (choice) {
        case "1":
          await organizeFiles();
          break;

        case "2":
          await findDuplicates();
          break;

        case "3":
          await removeDuplicates();
          break;

        case "4":
          await restoreDuplicates();
          break;

        case "5":
          await selectFolder();
          break;

        case "6":
          console.log("Goodbye!");
          return;

        default:
          console.log("Invalid choice!");
      }
    } catch (error) {
      console.log("Error:", error.message);
    }
  }
}

main()
  .catch((error) => console.error(error.message))
  .finally(() => rl.close());
