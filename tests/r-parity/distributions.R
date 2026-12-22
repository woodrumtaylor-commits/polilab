# Run by generate-references.ts:  Rscript distributions.R <output.json>
library(jsonlite)
out <- commandArgs(TRUE)[1]

t <- expand.grid(t = c(0, 1e-8, 0.001, 0.3, 1, 1.96, 2.5, 5, 10, 20, 37), df = c(1, 2, 3.7, 10, 29.5, 100, 1435, 59999, 2e6))
t$p <- 2 * pt(-abs(t$t), t$df)
f <- expand.grid(f = c(1e-6, 0.2, 0.9, 1, 1.5, 3, 8, 25, 120, 700), df1 = c(0.8, 1, 2.63, 5, 12, 48.2, 300), df2 = c(1, 4, 25.5, 300, 1497, 59999, 3e6))
f$p <- pf(f$f, f$df1, f$df2, lower.tail = FALSE)
chi <- expand.grid(x = c(1e-6, 0.1, 1, 3.84, 10, 30, 80, 250, 1000), df = c(1, 2, 3, 6, 12, 40, 150, 700))
chi$p <- pchisq(chi$x, chi$df, lower.tail = FALSE)
q <- expand.grid(p = c(1e-10, 1e-4, 0.005, 0.025, 0.2, 0.5, 0.7, 0.975, 0.9995), df = c(1, 1.5, 2, 5, 27.3, 200, 1500, 59999, 1e7))
q$q <- qt(q$p, q$df)
norm <- data.frame(z = c(0, 1e-5, 0.5, 1, 1.96, 4, 8, 15, 30, 37))
norm$p <- 2 * pnorm(-norm$z)
write(toJSON(list(t = t, f = f, chisq = chi, qt = q, norm = norm), digits = I(17), dataframe = "columns"), out)
