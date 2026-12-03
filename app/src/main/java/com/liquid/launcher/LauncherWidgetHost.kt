package com.liquid.launcher

import android.appwidget.AppWidgetHost
import android.appwidget.AppWidgetHostView
import android.content.Context
import android.widget.FrameLayout

class LauncherWidgetHost(private val ctx: Context) {
    val host = AppWidgetHost(ctx, 0x4C51)
    private val views = mutableMapOf<Int, AppWidgetHostView>()
    private var container: FrameLayout? = null

    fun attachTo(container: FrameLayout) {
        this.container = container
        host.startListening()
    }

    fun detach() { host.stopListening() }

    fun createAndAdd(id: Int, info: android.appwidget.AppWidgetProviderInfo): AppWidgetHostView? {
        val parent = container ?: return null
        val view = host.createView(ctx, id, info)
        val lp = FrameLayout.LayoutParams(FrameLayout.LayoutParams.WRAP_CONTENT, FrameLayout.LayoutParams.WRAP_CONTENT)
        lp.leftMargin = 100
        lp.topMargin = 100
        view.layoutParams = lp
        parent.addView(view)
        views[id] = view
        return view
    }

    fun setBounds(id: Int, x: Int, y: Int, w: Int, h: Int) {
        val v = views[id] ?: return
        val lp = v.layoutParams as FrameLayout.LayoutParams
        lp.leftMargin = x; lp.topMargin = y; lp.width = w; lp.height = h
        v.layoutParams = lp
    }

    fun touchTargets(): List<AppWidgetHostView> = views.values.toList()
}
