let dashboardPagePrefetch: Promise<unknown> | undefined;

/** Load the dashboard route chunk before the user clicks a dashboard row. */
export function prefetchDashboardPage(): Promise<unknown> | undefined {
    if (!dashboardPagePrefetch) {
        dashboardPagePrefetch = import(
            /* webpackChunkName: "dash-page" */ '../datalens/pages/DashPage/DashPage'
        ).catch(() => {
            dashboardPagePrefetch = undefined;
        });
    }
    return dashboardPagePrefetch;
}
