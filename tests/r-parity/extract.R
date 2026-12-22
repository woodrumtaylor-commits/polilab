# Run by generate-references.ts:  Rscript extract.R <work dir>
#
# For every <id>.R in the work directory (the script PoliLab shows to students) this runs the script,
# reads the numbers off the R objects it leaves behind, and writes them to <id>.out.json in the shape of
# lib/stats/types.ts. Nothing is parsed from printed text.
suppressWarnings(suppressMessages({library(jsonlite); library(survey)}))
work <- commandArgs(TRUE)[1]
setwd(work)

num <- function(x) as.vector(unname(x))
rows <- function(m) lapply(seq_len(nrow(m)), function(i) I(num(m[i, ])))  # I() keeps one-column rows as arrays
z <- qnorm(0.975)

describe <- function(e, spec) {
  out <- list(kind = "describe")
  weighted <- !is.null(e$cases)
  if (!is.null(e$frequencies)) {
    f <- e$frequencies
    out$frequencies <- lapply(seq_len(nrow(f)), function(i) {
      row <- list(label = row.names(f)[i], n = f$n[i], percent = f$percent[i], se = f$se[i],
                  ciLow = f$low[i], ciHigh = f$high[i])
      if (!is.null(f$cumulative)) row$cumulativePercent <- f$cumulative[i]
      row
    })
    if (is.null(e$average) && !is.null(f$cumulative))
      out$median <- list(label = row.names(f)[which(round(f$cumulative, 8) >= 50)[1]])
  }
  if (!is.null(e$average)) {
    if (weighted) {
      x <- e$cases$variables[[spec$variable]]
      ci <- num(confint(e$average))
      q <- num(e$quartiles[[1]])
      out$summary <- list(n = length(x), mean = num(coef(e$average)), se = num(SE(e$average)), ciLow = ci[1], ciHigh = ci[2],
                          sd = num(e$std_dev), min = min(x), q1 = q[1], median = q[2], q3 = q[3], max = max(x))
    } else {
      x <- e$d[[spec$variable]]
      q <- num(quantile(x))
      ci <- num(t.test(x)$conf.int)
      stopifnot(isTRUE(all.equal(ci, num(e$interval))))
      out$summary <- list(n = e$n, mean = e$average, se = e$std_error, ciLow = e$interval[1], ciHigh = e$interval[2],
                          sd = e$std_dev, min = q[1], q1 = q[2], median = q[3], q3 = q[4], max = q[5])
    }
  }
  out
}

one_table <- function(tab, test, chi2, cramers_v, data, weighted) {
  counts <- if (weighted) xtabs(as.formula(paste("~", paste(names(dimnames(tab)), collapse = "+"))), data, drop.unused.levels = TRUE) else tab
  expected <- outer(rowSums(tab), colSums(tab)) / sum(tab)
  out <- list(
    rowCats = lapply(rownames(tab), function(l) list(label = l)), colCats = lapply(colnames(tab), function(l) list(label = l)),
    counts = rows(counts), weightedCounts = rows(tab), colPercent = rows(100 * prop.table(tab, 2)),
    rowPercent = rows(100 * prop.table(tab, 1)), totalPercent = rows(100 * prop.table(tab)),
    n = sum(counts), cellsBelow5 = sum(expected < 5))
  if (is.null(test) || inherits(test, "try-error")) {
    out["test"] <- list(NULL)
    return(out)
  }
  out$cramersV <- num(cramers_v)
  out$test <- if (weighted) {
    list(chi2 = chi2, f = num(test$statistic), ndf = num(test$parameter[1]), ddf = num(test$parameter[2]), p = num(test$p.value))
  } else {
    list(chi2 = chi2, df = num(test$parameter), p = num(test$p.value))
  }
  out
}

crosstab <- function(e, spec) {
  weighted <- !is.null(e$cases)
  data <- if (weighted) e$cases$variables else e$d
  if (is.null(spec$control))
    return(list(table = one_table(e$tab, e$test, e$chi2, e$cramers_v, data, weighted)))
  pack <- function(r, data) one_table(r$table, r$test, r$chi2, r$cramers_v, data, weighted)
  control <- data[[paste0(spec$control, "_f")]]
  list(table = pack(e$overall, data),
       layers = lapply(names(e$by_control), function(l) list(category = list(label = l), table = pack(e$by_control[[l]], data[control == l, ]))))
}

mean_test <- function(test) {
  if (inherits(test, "svyttest") || (inherits(test, "htest") && grepl("Welch", test$method)))
    list(statistic = num(test$statistic), df = num(test$parameter), p = num(test$p.value))
  else if (inherits(test, "regTermTest"))
    list(statistic = num(test$Ftest), df = num(test$df), df2 = num(test$ddf), p = num(test$p))
  else if (inherits(test, "anova"))
    list(statistic = test[1, "F value"], df = test$Df[1], df2 = test$Df[2], p = test[1, "Pr(>F)"])
  else
    list(statistic = num(test$statistic), df = num(test$parameter[1]), df2 = num(test$parameter[2]), p = num(test$p.value))
}

one_means <- function(means, overall, variances, test, eta, data, spec, weighted) {
  out <- list()
  if (weighted) {
    y <- data[[spec$outcome]]
    n <- as.vector(table(droplevels(data[[paste0(spec$group, "_f")]])))
    ci <- confint(means)
    out$groups <- lapply(seq_len(nrow(means)), function(i) list(
      category = list(label = as.character(means[i, 1])), n = n[i], mean = num(coef(means))[i], se = num(SE(means))[i],
      ciLow = num(ci[i, 1]), ciHigh = num(ci[i, 2]), sd = sqrt(num(coef(variances))[i])))
    all <- num(confint(overall))
    out$overall <- list(n = length(y), mean = num(coef(overall)), se = num(SE(overall)), ciLow = all[1], ciHigh = all[2])
  } else {
    pack <- function(v) list(n = v[["n"]], mean = v[["mean"]], sd = v[["sd"]], se = v[["se"]], ciLow = v[["low"]], ciHigh = v[["high"]])
    out$groups <- lapply(seq_len(nrow(means)), function(i) c(list(category = list(label = rownames(means)[i])), pack(means[i, ])))
    out$overall <- pack(overall)
  }
  if (is.null(test) || inherits(test, "try-error")) {
    out["test"] <- list(NULL)
    return(out)
  }
  out$test <- mean_test(test)
  out$etaSquared <- num(eta)
  if (nrow(means) == 2) {
    ci <- num(if (weighted) confint(test) else test$conf.int)
    out$difference <- list(
      estimate = if (weighted) num(test$estimate) else num(test$estimate[1] - test$estimate[2]),
      se = if (weighted) num(test$estimate / test$statistic) else test$stderr, ciLow = ci[1], ciHigh = ci[2])
  }
  out
}

means <- function(e, spec) {
  weighted <- !is.null(e$cases)
  data <- if (weighted) e$cases$variables else e$d
  if (is.null(spec$control))
    return(list(table = one_means(e$means, e$overall, e$variances, e$test, e$eta_squared, data, spec, weighted)))
  pack <- function(r, data) one_means(r$means, r$overall, r$variances, r$test, r$eta_squared, data, spec, weighted)
  control <- data[[paste0(spec$control, "_f")]]
  list(table = pack(e$overall, data),
       layers = lapply(names(e$by_control), function(l) list(category = list(label = l), table = pack(e$by_control[[l]], data[control == l, ]))))
}

correlation <- function(e, spec) {
  s <- coef(summary(e$line))
  out <- list(r = num(e$r), r2 = num(e$r)^2, line = list(intercept = s[1, 1], slope = s[2, 1], slopeSe = s[2, 2]))
  out$test <- if (!is.null(e$cases)) list(statistic = s[2, 3], df = e$line$df.residual, p = s[2, 4])
              else list(statistic = num(e$test$statistic), df = num(e$test$parameter), p = e$test$p.value)
  out
}

regression <- function(e, spec) {
  weighted <- !is.null(e$cases)
  m <- e$model
  s <- coef(summary(m))
  ci <- if (is.null(e$interval)) confint(m) else e$interval
  logit <- spec$model == "logit"
  out <- list(dfResidual = df.residual(m), sample = list(nValid = length(fitted(m))))
  out$coefficients <- lapply(seq_len(nrow(s)), function(i) {
    k <- list(estimate = s[i, 1], se = s[i, 2], statistic = s[i, 3], p = s[i, 4], ciLow = ci[i, 1], ciHigh = ci[i, 2])
    if (logit) k <- c(k, oddsRatio = exp(s[i, 1]), oddsRatioLow = exp(ci[i, 1]), oddsRatioHigh = exp(ci[i, 2]))
    k
  })
  if (logit) {
    out$iterations <- m$iter
    out$fit <- list(nullDeviance = m$null.deviance, deviance = m$deviance, pseudoR2 = num(e$pseudo_r2), percentCorrect = num(e$percent_correct))
    out$predictedChanges <- lapply(seq_len(nrow(e$changes)), function(i) list(probabilityFrom = e$changes[i, 1], probabilityTo = e$changes[i, 2]))
  } else if (weighted) {
    out$fit <- list(r2 = e$r_squared, adjR2 = e$adj_r_squared, sigma = e$sigma)
  } else {
    t <- summary(m)
    f <- t$fstatistic
    out$fit <- list(r2 = t$r.squared, adjR2 = t$adj.r.squared, sigma = t$sigma, fStatistic = f[[1]], fDf1 = f[[2]], fDf2 = f[[3]],
                    fP = pf(f[[1]], f[[2]], f[[3]], lower.tail = FALSE))
  }
  out
}

for (file in list.files(pattern = "\\.R$")) {
  id <- sub("\\.R$", "", file)
  spec <- fromJSON(paste0(id, ".spec.json"), simplifyVector = FALSE)
  # A fresh environment per script. print.eval shows what a student would see (kept in <id>.log).
  env <- new.env(parent = globalenv())
  sink(paste0(id, ".log"))
  result <- tryCatch({
    suppressWarnings(suppressMessages(source(file, local = env, print.eval = TRUE)))
    as.environment(env)
    get(spec$kind)(as.list(env, all.names = TRUE), spec)
  }, error = function(err) list(error = conditionMessage(err)))
  sink()
  write(toJSON(result, digits = I(17), auto_unbox = TRUE, null = "null", na = "string"), paste0(id, ".out.json"))
}
cat(R.version.string, "survey", as.character(packageVersion("survey")), "\n", file = "version.txt")
