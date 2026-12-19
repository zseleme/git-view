use serde::Serialize;
use std::collections::HashMap;
use std::path::Path;
use std::process::Command;

#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;

#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x08000000;

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct GitRef {
    pub name: String,
    pub full_name: String,
    pub oid: String,
    #[serde(rename = "type")]
    pub ref_type: String,
    pub remote: Option<String>,
    pub ahead: Option<u32>,
    pub behind: Option<u32>,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct GitAuthor {
    pub name: String,
    pub email: String,
    pub timestamp: i64,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct GitCommit {
    pub oid: String,
    pub message: String,
    pub subject: String,
    pub body: String,
    pub author: GitAuthor,
    pub parents: Vec<String>,
    pub refs: Vec<GitRef>,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ChangedFile {
    pub path: String,
    pub old_path: Option<String>,
    pub status: String,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct StashEntry {
    pub index: usize,
    pub oid: String,
    pub message: String,
    pub timestamp: i64,
    pub author_name: String,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ReflogEntry {
    pub index: usize,
    pub old_oid: String,
    pub new_oid: String,
    pub message: String,
    pub timestamp: i64,
    pub committer_name: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RepoSummary {
    pub name: String,
    pub current_branch: Option<String>,
    pub head_oid: Option<String>,
    pub branches: Vec<GitRef>,
    pub remotes: Vec<GitRef>,
    pub tags: Vec<GitRef>,
    pub stashes: Vec<StashEntry>,
    pub reflog: Vec<ReflogEntry>,
    pub commits: Vec<GitCommit>,
    pub has_more_commits: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileDiffTexts {
    pub old_text: String,
    pub new_text: String,
}

fn run_git_bytes(repo_path: &str, args: &[&str]) -> Result<Vec<u8>, String> {
    let mut cmd = Command::new("git");
    cmd.arg("-C").arg(repo_path).args(args);
    #[cfg(target_os = "windows")]
    cmd.creation_flags(CREATE_NO_WINDOW);

    let output = cmd
        .output()
        .map_err(|e| format!("Falha ao executar git: {e}"))?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
        let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
        let msg = if !stderr.is_empty() { stderr } else { stdout };
        return Err(if msg.is_empty() {
            format!("Comando git falhou com código {:?}", output.status.code())
        } else {
            msg
        });
    }
    Ok(output.stdout)
}

fn run_git(repo_path: &str, args: &[&str]) -> Result<String, String> {
    let bytes = run_git_bytes(repo_path, args)?;
    Ok(String::from_utf8_lossy(&bytes).to_string())
}

fn parse_track_counts(track: &str) -> (Option<u32>, Option<u32>) {
    // e.g. "[ahead 1, behind 9]" or "[ahead 2]" or "[behind 3]"
    let mut ahead = None;
    let mut behind = None;
    let clean = track.trim_matches(|c| c == '[' || c == ']');
    for part in clean.split(',') {
        let p = part.trim();
        if let Some(rest) = p.strip_prefix("ahead ") {
            ahead = rest.trim().parse::<u32>().ok();
        } else if let Some(rest) = p.strip_prefix("behind ") {
            behind = rest.trim().parse::<u32>().ok();
        }
    }
    (ahead, behind)
}

#[tauri::command]
fn load_repo_summary(repo_path: String, max_commits: usize) -> Result<RepoSummary, String> {
    let check = run_git(&repo_path, &["rev-parse", "--is-inside-work-tree"])
        .map_err(|_| format!("A pasta \"{repo_path}\" não é um repositório Git válido."))?;
    if check.trim() != "true" {
        return Err(format!("A pasta \"{repo_path}\" não é um repositório Git válido."));
    }

    let name = Path::new(&repo_path)
        .file_name()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| repo_path.clone());

    let current_branch = run_git(&repo_path, &["symbolic-ref", "--short", "HEAD"])
        .ok()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());

    let head_oid = run_git(&repo_path, &["rev-parse", "HEAD"])
        .ok()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());

    let mut refs_by_oid: HashMap<String, Vec<GitRef>> = HashMap::new();

    // Local branches
    let branches_raw = run_git(
        &repo_path,
        &[
            "for-each-ref",
            "--format=%(refname:short)%x1f%(refname)%x1f%(objectname)%x1f%(upstream:track)",
            "refs/heads",
        ],
    )
    .unwrap_or_default();

    let mut branches = Vec::new();
    for line in branches_raw.lines() {
        let cols: Vec<&str> = line.split('\x1f').collect();
        if cols.len() < 3 {
            continue;
        }
        let (ahead, behind) = parse_track_counts(cols.get(3).copied().unwrap_or(""));
        let r = GitRef {
            name: cols[0].to_string(),
            full_name: cols[1].to_string(),
            oid: cols[2].to_string(),
            ref_type: "branch".to_string(),
            remote: None,
            ahead,
            behind,
        };
        refs_by_oid.entry(r.oid.clone()).or_default().push(r.clone());
        branches.push(r);
    }

    // Remote branches
    let remotes_raw = run_git(
        &repo_path,
        &[
            "for-each-ref",
            "--format=%(refname:short)%x1f%(refname)%x1f%(objectname)",
            "refs/remotes",
        ],
    )
    .unwrap_or_default();

    let mut remotes = Vec::new();
    for line in remotes_raw.lines() {
        let cols: Vec<&str> = line.split('\x1f').collect();
        if cols.len() < 3 {
            continue;
        }
        if cols[0].ends_with("/HEAD") {
            continue;
        }
        let remote_name = cols[0].split('/').next().map(|s| s.to_string());
        let r = GitRef {
            name: cols[0].to_string(),
            full_name: cols[1].to_string(),
            oid: cols[2].to_string(),
            ref_type: "remote".to_string(),
            remote: remote_name,
            ahead: None,
            behind: None,
        };
        refs_by_oid.entry(r.oid.clone()).or_default().push(r.clone());
        remotes.push(r);
    }

    // Tags
    let tags_raw = run_git(
        &repo_path,
        &[
            "for-each-ref",
            "--format=%(refname:short)%x1f%(refname)%x1f%(*objectname)%x1f%(objectname)",
            "refs/tags",
        ],
    )
    .unwrap_or_default();

    let mut tags = Vec::new();
    for line in tags_raw.lines() {
        let cols: Vec<&str> = line.split('\x1f').collect();
        if cols.len() < 4 {
            continue;
        }
        let peeled = if cols[2].is_empty() { cols[3] } else { cols[2] };
        let r = GitRef {
            name: cols[0].to_string(),
            full_name: cols[1].to_string(),
            oid: peeled.to_string(),
            ref_type: "tag".to_string(),
            remote: None,
            ahead: None,
            behind: None,
        };
        refs_by_oid.entry(r.oid.clone()).or_default().push(r.clone());
        tags.push(r);
    }

    // Commits (fetch max_commits + 1 to know if hasMore)
    let limit_arg = format!("{}", max_commits + 1);
    let log_raw = run_git(
        &repo_path,
        &[
            "log",
            "--all",
            "--date-order",
            "-n",
            &limit_arg,
            "--format=%H%x1f%P%x1f%an%x1f%ae%x1f%at%x1f%s%x1f%b%x1e",
        ],
    )
    .unwrap_or_default();

    let mut commits = Vec::new();
    for rec in log_raw.split('\x1e') {
        let trimmed = rec.trim_start_matches(['\n', '\r']);
        if trimmed.is_empty() {
            continue;
        }
        let cols: Vec<&str> = trimmed.split('\x1f').collect();
        if cols.len() < 6 {
            continue;
        }
        let oid = cols[0].trim().to_string();
        let parents: Vec<String> = cols[1]
            .split_whitespace()
            .map(|s| s.to_string())
            .collect();
        let author_name = cols[2].to_string();
        let author_email = cols[3].to_string();
        let timestamp = cols[4].trim().parse::<i64>().unwrap_or(0);
        let subject = cols[5].trim().to_string();
        let body = cols.get(6).copied().unwrap_or("").trim().to_string();
        let message = if body.is_empty() {
            subject.clone()
        } else {
            format!("{subject}\n\n{body}")
        };
        let refs = refs_by_oid.get(&oid).cloned().unwrap_or_default();
        commits.push(GitCommit {
            oid,
            message,
            subject,
            body,
            author: GitAuthor {
                name: author_name,
                email: author_email,
                timestamp,
            },
            parents,
            refs,
        });
    }

    let has_more_commits = commits.len() > max_commits;
    if has_more_commits {
        commits.truncate(max_commits);
    }

    // Stashes
    let stash_raw = run_git(
        &repo_path,
        &["stash", "list", "--format=%H%x1f%ct%x1f%cn%x1f%gs%x1e"],
    )
    .unwrap_or_default();

    let mut stashes = Vec::new();
    for (idx, rec) in stash_raw.split('\x1e').enumerate() {
        let trimmed = rec.trim();
        if trimmed.is_empty() {
            continue;
        }
        let cols: Vec<&str> = trimmed.split('\x1f').collect();
        if cols.len() < 4 {
            continue;
        }
        stashes.push(StashEntry {
            index: idx,
            oid: cols[0].trim().to_string(),
            timestamp: cols[1].trim().parse::<i64>().unwrap_or(0),
            author_name: cols[2].trim().to_string(),
            message: cols[3].trim().to_string(),
        });
    }

    // Reflog
    let reflog_raw = run_git(
        &repo_path,
        &["reflog", "-n", "200", "--format=%H%x1f%ct%x1f%cn%x1f%gs%x1e"],
    )
    .unwrap_or_default();

    let mut reflog = Vec::new();
    for (idx, rec) in reflog_raw.split('\x1e').enumerate() {
        let trimmed = rec.trim();
        if trimmed.is_empty() {
            continue;
        }
        let cols: Vec<&str> = trimmed.split('\x1f').collect();
        if cols.len() < 4 {
            continue;
        }
        let oid = cols[0].trim().to_string();
        reflog.push(ReflogEntry {
            index: idx,
            old_oid: oid.clone(),
            new_oid: oid,
            timestamp: cols[1].trim().parse::<i64>().unwrap_or(0),
            committer_name: cols[2].trim().to_string(),
            message: cols[3].trim().to_string(),
        });
    }

    Ok(RepoSummary {
        name,
        current_branch,
        head_oid,
        branches,
        remotes,
        tags,
        stashes,
        reflog,
        commits,
        has_more_commits,
    })
}

#[tauri::command]
fn get_commit_details(repo_path: String, oid: String) -> Result<GitCommit, String> {
    let raw = run_git(
        &repo_path,
        &[
            "show",
            "-s",
            "--format=%H%x1f%P%x1f%an%x1f%ae%x1f%at%x1f%s%x1f%b",
            &oid,
        ],
    )?;
    let cols: Vec<&str> = raw.split('\x1f').collect();
    if cols.len() < 6 {
        return Err("Commit não encontrado".to_string());
    }
    let subject = cols[5].trim().to_string();
    let body = cols.get(6).copied().unwrap_or("").trim().to_string();
    let message = if body.is_empty() {
        subject.clone()
    } else {
        format!("{subject}\n\n{body}")
    };
    Ok(GitCommit {
        oid: cols[0].trim().to_string(),
        message,
        subject,
        body,
        author: GitAuthor {
            name: cols[2].to_string(),
            email: cols[3].to_string(),
            timestamp: cols[4].trim().parse::<i64>().unwrap_or(0),
        },
        parents: cols[1].split_whitespace().map(|s| s.to_string()).collect(),
        refs: vec![],
    })
}

#[tauri::command]
fn get_changed_files(repo_path: String, oid: String) -> Result<Vec<ChangedFile>, String> {
    let raw = run_git(
        &repo_path,
        &["diff-tree", "--no-commit-id", "--name-status", "-r", "--root", &oid],
    )?;
    let mut files = Vec::new();
    for line in raw.lines() {
        let parts: Vec<&str> = line.split('\t').collect();
        if parts.is_empty() {
            continue;
        }
        let code = parts[0].chars().next().unwrap_or('M');
        match code {
            'R' | 'C' if parts.len() >= 3 => {
                files.push(ChangedFile {
                    path: parts[2].to_string(),
                    old_path: Some(parts[1].to_string()),
                    status: if code == 'R' { "R" } else { "A" }.to_string(),
                });
            }
            _ if parts.len() >= 2 => {
                let status = match code {
                    'A' => "A",
                    'D' => "D",
                    _ => "M",
                };
                files.push(ChangedFile {
                    path: parts[1].to_string(),
                    old_path: None,
                    status: status.to_string(),
                });
            }
            _ => {}
        }
    }
    files.sort_by(|a, b| a.path.cmp(&b.path));
    Ok(files)
}

fn read_git_blob_text(repo_path: &str, spec: &str) -> String {
    match run_git_bytes(repo_path, &["show", spec]) {
        Ok(bytes) => {
            let sample = &bytes[..bytes.len().min(8192)];
            if sample.contains(&0) {
                "[Arquivo binário]".to_string()
            } else {
                String::from_utf8_lossy(&bytes).to_string()
            }
        }
        Err(_) => String::new(),
    }
}

#[tauri::command]
fn get_file_diff_texts(
    repo_path: String,
    oid: String,
    file_path: String,
) -> Result<FileDiffTexts, String> {
    let old_spec = format!("{oid}^:{file_path}");
    let new_spec = format!("{oid}:{file_path}");
    let old_text = read_git_blob_text(&repo_path, &old_spec);
    let new_text = read_git_blob_text(&repo_path, &new_spec);
    Ok(FileDiffTexts { old_text, new_text })
}

#[tauri::command]
fn git_create_branch(
    repo_path: String,
    name: String,
    start_oid: Option<String>,
    checkout: bool,
) -> Result<(), String> {
    let start = start_oid.unwrap_or_else(|| "HEAD".to_string());
    if checkout {
        run_git(&repo_path, &["checkout", "-b", &name, &start])?;
    } else {
        run_git(&repo_path, &["branch", &name, &start])?;
    }
    Ok(())
}

#[tauri::command]
fn git_create_tag(
    repo_path: String,
    name: String,
    target_oid: String,
    message: Option<String>,
) -> Result<(), String> {
    let msg = message.unwrap_or_default();
    if msg.trim().is_empty() {
        run_git(&repo_path, &["tag", &name, &target_oid])?;
    } else {
        run_git(&repo_path, &["tag", "-a", &name, &target_oid, "-m", msg.trim()])?;
    }
    Ok(())
}

#[tauri::command]
fn git_checkout(repo_path: String, branch_name: String) -> Result<(), String> {
    run_git(&repo_path, &["checkout", &branch_name])?;
    Ok(())
}

#[tauri::command]
fn git_merge(repo_path: String, branch_name: String) -> Result<(), String> {
    run_git(&repo_path, &["merge", &branch_name])?;
    Ok(())
}

#[tauri::command]
fn git_pull(repo_path: String) -> Result<String, String> {
    run_git(&repo_path, &["pull"])
}

#[tauri::command]
fn git_push(repo_path: String) -> Result<String, String> {
    run_git(&repo_path, &["push"])
}

#[tauri::command]
fn git_rebase(repo_path: String, onto: String) -> Result<String, String> {
    run_git(&repo_path, &["rebase", &onto])
}

#[tauri::command]
fn git_cherry_pick(repo_path: String, oid: String) -> Result<String, String> {
    run_git(&repo_path, &["cherry-pick", &oid])
}

#[tauri::command]
fn git_revert(repo_path: String, oid: String) -> Result<String, String> {
    run_git(&repo_path, &["revert", "--no-edit", &oid])
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            load_repo_summary,
            get_commit_details,
            get_changed_files,
            get_file_diff_texts,
            git_create_branch,
            git_create_tag,
            git_checkout,
            git_merge,
            git_pull,
            git_push,
            git_rebase,
            git_cherry_pick,
            git_revert,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
