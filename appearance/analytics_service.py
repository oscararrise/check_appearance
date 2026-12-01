"""Read-only operational analytics. No external service calls."""
from datetime import date, datetime, time, timedelta
from zoneinfo import ZoneInfo
from django.db.models import Count, Q, F
from django.db.models.functions import TruncDay, TruncWeek, TruncMonth, ExtractHour, ExtractIsoWeekDay
from django.utils import timezone
from .models import PreparationScan, AppearanceCheck, PowerAutomateDelivery

TZ = ZoneInfo("America/Bogota")
SHIFTS = ("MORNING", "AFTERNOON", "NIGHT")
STATUSES = ("READY", "NOT_READY", "DECLINED")
TRUNCS = {"daily": TruncDay, "weekly": TruncWeek, "monthly": TruncMonth}

def filters(params):
    today = timezone.now().astimezone(TZ).date()
    try:
        start = date.fromisoformat(params.get("start") or str(today - timedelta(days=29)))
        end = date.fromisoformat(params.get("end") or str(today))
    except ValueError:
        raise ValueError("Invalid date.")
    if end < start or (end-start).days >= 365:
        raise ValueError("Select a valid range of up to 365 days.")
    if end == date.max:
        raise ValueError("Invalid end date.")
    result = {"start": str(start), "end": str(end)}
    for key, choices, default in (
        ("process", ("all", "preparation", "check"), "all"),
        ("shift", ("", *SHIFTS), ""),
        ("status", ("", *STATUSES), ""),
        ("punctuality", ("", "on_time", "late", "unknown"), ""),
        ("granularity", tuple(TRUNCS), "daily"),
    ):
        value = params.get(key, default)
        if value not in choices:
            raise ValueError("Invalid " + key)
        result[key] = value
    result["role"] = params.get("role", "")
    if len(result["role"]) > 255:
        raise ValueError("Invalid role")
    return result

def queries(f, apply_check_filters=True):
    start = datetime.combine(date.fromisoformat(f["start"]), time.min, TZ)
    end = datetime.combine(date.fromisoformat(f["end"])+timedelta(days=1), time.min, TZ)
    p = PreparationScan.objects.filter(recorded_at__gte=start, recorded_at__lt=end).order_by()
    c = AppearanceCheck.objects.filter(recorded_at__gte=start, recorded_at__lt=end).order_by()
    if f["shift"]:
        p, c = p.filter(shift=f["shift"]), c.filter(shift=f["shift"])
    if f["role"]:
        role = "" if f["role"] == "__blank__" else f["role"]
        p, c = p.filter(role=role), c.filter(role=role)
    if apply_check_filters:
        if f["status"]:
            c = c.filter(status=f["status"])
        if f["punctuality"]:
            c = c.filter(is_late={"on_time":False,"late":True,"unknown":None}[f["punctuality"]])
    if f["process"] == "preparation":
        c = c.none()
    if f["process"] == "check":
        p = p.none()
    return p,c

def rate(n,d):
    return round(100*n/d,1) if d else None

def counts(q):
    return q.aggregate(total=Count("pk"), unique=Count("employee_id", distinct=True, filter=~Q(employee_id="")))

def checks(q):
    a=q.aggregate(total=Count("pk"), unique=Count("employee_id",distinct=True,filter=~Q(employee_id="")),
        ready=Count("pk",filter=Q(status="READY")), not_ready=Count("pk",filter=Q(status="NOT_READY")),
        declined=Count("pk",filter=Q(status="DECLINED")), on_time=Count("pk",filter=Q(is_late=False)),
        late=Count("pk",filter=Q(is_late=True)), unknown=Count("pk",filter=Q(is_late=None)))
    known=a["on_time"]+a["late"]
    a.update(ready_rate=rate(a["ready"],a["total"]), late_rate=rate(a["late"],known), punctuality_rate=rate(a["on_time"],known))
    return a

def grouped(q, field):
    return {str(r[field]):r["total"] for r in q.values(field).annotate(total=Count("pk")).order_by()}

def combined(p,c,field):
    a,b=grouped(p,field),grouped(c,field)
    return [{"label":k or "Not recorded","preparation":a.get(k,0),"check":b.get(k,0)} for k in sorted(a.keys()|b.keys())]

def time_series(p,c,granularity):
    trunc=TRUNCS[granularity]
    return combined(p.annotate(bucket=trunc("recorded_at",tzinfo=TZ)),c.annotate(bucket=trunc("recorded_at",tzinfo=TZ)),"bucket")

def shift_day(row):
    local=row["recorded_at"].astimezone(TZ)
    return local.date()-timedelta(days=1) if row["shift"]=="NIGHT" and local.hour<4 else local.date()

def matching(f):
    # Conservative: exactly one preparation and one check per employee/shift/day.
    # Load boundary context before evaluating the filtered checks.
    from collections import defaultdict
    from statistics import median
    if f["process"] != "all":
        return {"average":None,"median":None,"matched":0,"eligible":0,"coverage":None,"distribution":[]}
    expanded={**f,"start":str(date.fromisoformat(f["start"])-timedelta(days=1)),
              "end":str(date.fromisoformat(f["end"])+timedelta(days=1)),
              "shift":"","role":"","status":"","punctuality":""}
    p,c=queries(expanded)
    _,selected=queries(f)
    eligible=selected.count()
    if p.count()+c.count()>100000:
        return {"average":None,"median":None,"matched":0,"eligible":eligible,"coverage":None,"distribution":[],"limited":True}
    groups=defaultdict(lambda:[[],[]])
    for i,qs in enumerate((p,c)):
        for row in qs.values("pk","employee_id","shift","recorded_at").iterator(chunk_size=2000):
            if row["employee_id"]:
                groups[(row["employee_id"],row["shift"],shift_day(row))][i].append(row)
    ids=set(selected.values_list("pk",flat=True))
    durations=[]
    for pp,cc in groups.values():
        if len(pp)==len(cc)==1 and cc[0]["pk"] in ids:
            minutes=(cc[0]["recorded_at"]-pp[0]["recorded_at"]).total_seconds()/60
            if 0<minutes<480:
                durations.append(minutes)
    limits=[15,30,60,120,480]
    bins=[0]*len(limits)
    for d in durations:
        for i,limit in enumerate(limits):
            if d<limit:
                bins[i]+=1
                break
    return {"average":round(sum(durations)/len(durations),1) if durations else None,
            "median":round(median(durations),1) if durations else None,"matched":len(durations),
            "eligible":eligible,"coverage":rate(len(durations),eligible),
            "distribution":[{"label":label,"total":n} for label,n in zip(("0–15","15–30","30–60","60–120","120–480"),bins)]}

def summary(f):
    p,c=queries(f)
    pc,cc=counts(p),checks(c)
    span=(date.fromisoformat(f["end"])-date.fromisoformat(f["start"])).days+1
    prev={**f,"start":str(date.fromisoformat(f["start"])-timedelta(days=span)),
          "end":str(date.fromisoformat(f["start"])-timedelta(days=1))}
    pp,cp=queries(prev)
    shifts=[]
    for shift in SHIFTS:
        shifts.append({"label":shift,**checks(c.filter(shift=shift))})
    heat=[]
    for name,q in (("preparation",p),("check",c)):
        rows=q.annotate(day=ExtractIsoWeekDay("recorded_at",tzinfo=TZ),hour=ExtractHour("recorded_at",tzinfo=TZ)).values("day","hour").annotate(total=Count("pk"))
        heat.extend({"process":name,**r} for r in rows)
    # Latest outcome is evaluated before status/punctuality filtering.
    _,all_checks=queries(f,False)
    latest={}
    final=None
    if all_checks.count()<=100000:
        for row in all_checks.values("employee_id","shift","recorded_at","pk","status","is_late").order_by("recorded_at","pk").iterator(chunk_size=2000):
            if row["employee_id"]:
                latest[(row["employee_id"],row["shift"],shift_day(row))]=row
        rows=[r for r in latest.values() if (not f["status"] or r["status"]==f["status"]) and
              (not f["punctuality"] or r["is_late"] is {"on_time":False,"late":True,"unknown":None}[f["punctuality"]])]
        final={"participations":len(rows),"ready":sum(r["status"]=="READY" for r in rows)}
        final["ready_rate"]=rate(final["ready"],final["participations"])
    delivery=grouped(PowerAutomateDelivery.objects.filter(appearance_check__in=c).order_by(),"status")
    return {"filters":f,"preparation":pc,"check":cc,"previous":{"preparation":counts(pp),"check":checks(cp)},
            "activity":time_series(p,c,f["granularity"]),"shifts":combined(p,c,"shift"),"roles":combined(p,c,"role"),
            "shift_rates":shifts,"hourly":combined(p.annotate(hour=ExtractHour("recorded_at",tzinfo=TZ)),c.annotate(hour=ExtractHour("recorded_at",tzinfo=TZ)),"hour"),
            "heatmap":heat,"matching":matching(f),"final":final,"delivery":delivery,
            "generated_at":timezone.now().astimezone(TZ).isoformat()}
