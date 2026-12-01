from io import BytesIO
from django.contrib.auth.decorators import login_required
from django.http import JsonResponse, HttpResponse
from django.shortcuts import render
from django.views.decorators.http import require_GET
from django.views.decorators.cache import never_cache
from openpyxl import Workbook
from .analytics_service import filters, queries, summary
from .models import PreparationScan, AppearanceCheck

@login_required
@require_GET
@never_cache
def dashboard(request):
    return render(request,"appearance/analytics.html")

@login_required
@require_GET
@never_cache
def analytics_summary(request):
    try:
        return JsonResponse(summary(filters(request.GET)))
    except (ValueError, OverflowError) as exc:
        return JsonResponse({"error":str(exc)},status=400)

@login_required
@require_GET
@never_cache
def analytics_filters(request):
    roles=set()
    for model in (PreparationScan,AppearanceCheck):
        roles.update(model.objects.order_by().values_list("role",flat=True).distinct())
    return JsonResponse({"roles":sorted(roles)})

@login_required
@require_GET
@never_cache
def analytics_export(request):
    try:
        data=summary(filters(request.GET))
    except (ValueError, OverflowError) as exc:
        return JsonResponse({"error":str(exc)},status=400)
    wb=Workbook()
    ws=wb.active
    ws.title="Summary"
    def safe(v):
        return "'"+v if isinstance(v,str) and v.startswith(("=","+","-","@","\t","\r")) else v
    def append(sheet,row):
        sheet.append([safe(v) for v in row])
    for section in ("filters","preparation","check","final","matching","delivery"):
        for key,value in (data.get(section) or {}).items():
            if not isinstance(value,(list,dict)):
                append(ws,[section,key,value])
    for key in ("activity","shifts","roles","shift_rates","hourly","heatmap"):
        sheet=wb.create_sheet(key)
        rows=data[key]
        if rows:
            headers=list(rows[0])
            append(sheet,headers)
            for row in rows:
                append(sheet,[row.get(h) for h in headers])
    sheet=wb.create_sheet("Duration distribution")
    append(sheet,["Minutes","Count"])
    for row in data["matching"]["distribution"]:
        append(sheet,[row["label"],row["total"]])
    for sheet in wb:
        sheet.freeze_panes="A2"
        for col in sheet.columns:
            sheet.column_dimensions[col[0].column_letter].width=min(60,max(14,max(len(str(cell.value or "")) for cell in col)+2))
    buffer=BytesIO()
    wb.save(buffer)
    response=HttpResponse(buffer.getvalue(),content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
    response["Content-Disposition"]='attachment; filename="appearance-analytics.xlsx"'
    return response
