package com.parkease;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import java.math.*;
import java.sql.Timestamp;
import java.time.*;
import java.time.format.DateTimeFormatter;
import java.util.*;

@Service
public class ParkingService {
 private final JdbcTemplate db;
 private final Map<String,BigDecimal> rates=Map.of("CAR",new BigDecimal("3.00"),"MOTORCYCLE",new BigDecimal("1.50"),"VAN",new BigDecimal("4.00"));
 public ParkingService(JdbcTemplate db){this.db=db;}

 public List<Map<String,Object>> workers(){
  return db.queryForList("""
   SELECT w.id,
          w.worker_code AS workerCode,
          w.full_name AS fullName,
          w.active AS workerActive,
          COALESCE(u.active,0) AS accountActive,
          COALESCE(u.status,'NO_ACCOUNT') AS accountStatus,
          CASE
            WHEN w.active=FALSE OR COALESCE(u.active,0)=0 THEN 'DEACTIVATED'
            WHEN EXISTS (
              SELECT 1 FROM worker_shifts sh
              WHERE sh.worker_id=w.id AND sh.status='ACTIVE'
            ) THEN 'ON_DUTY'
            ELSE 'OFF_DUTY'
          END AS workStatus
   FROM workers w
   LEFT JOIN app_users u ON u.worker_id=w.id
   ORDER BY w.full_name
  """);
 }
 public List<Map<String,Object>> spots(){return db.queryForList("SELECT id,spot_number AS spotNumber,spot_type AS spotType,status FROM parking_spots ORDER BY spot_number");}
 public List<Map<String,Object>> active(){
  var rows=db.queryForList("SELECT s.id,s.ticket_code AS ticketCode,s.plate_number AS plateNumber,s.vehicle_type AS vehicleType,p.spot_number AS spotNumber,s.entry_time AS entryTime,s.status,s.entry_worker_id AS entryWorkerId,w.full_name AS entryWorker FROM parking_sessions s JOIN parking_spots p ON p.id=s.spot_id JOIN workers w ON w.id=s.entry_worker_id WHERE s.status='ACTIVE' ORDER BY s.entry_time DESC");
  LocalDateTime now=LocalDateTime.now(); for(var r:rows){LocalDateTime entry=dt(r.get("entryTime"));long mins=Math.max(0,Duration.between(entry,now).toMinutes());r.put("minutesParked",mins);r.put("accruedFee",fee(entry,now,String.valueOf(r.get("vehicleType"))));} return rows;
 }
 public List<Map<String,Object>> history(LocalDate from,LocalDate to){
  String sql="SELECT s.id,s.ticket_code AS ticketCode,s.plate_number AS plateNumber,s.vehicle_type AS vehicleType,p.spot_number AS spotNumber,s.entry_time AS entryTime,s.exit_time AS exitTime,s.fee,s.payment_method AS paymentMethod,s.payment_status AS paymentStatus,s.status,s.entry_worker_id AS entryWorkerId,ew.full_name AS entryWorker,s.exit_worker_id AS exitWorkerId,xw.full_name AS exitWorker FROM parking_sessions s JOIN parking_spots p ON p.id=s.spot_id JOIN workers ew ON ew.id=s.entry_worker_id LEFT JOIN workers xw ON xw.id=s.exit_worker_id WHERE (s.entry_time >= ? AND s.entry_time < ?) OR (s.exit_time >= ? AND s.exit_time < ?) ORDER BY s.entry_time DESC";
  return db.queryForList(sql,Timestamp.valueOf(from.atStartOfDay()),Timestamp.valueOf(to.plusDays(1).atStartOfDay()),Timestamp.valueOf(from.atStartOfDay()),Timestamp.valueOf(to.plusDays(1).atStartOfDay()));
 }
 @Transactional
 public Map<String,Object> entry(String plate,String type,long workerId){
  if(!rates.containsKey(type))throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Unsupported vehicle type");
  requireWorker(workerId); requireActiveShift(workerId); Integer dup=db.queryForObject("SELECT COUNT(*) FROM parking_sessions WHERE plate_number=? AND status='ACTIVE'",Integer.class,plate);
  if(dup!=null&&dup>0)throw new ResponseStatusException(HttpStatus.CONFLICT,"This plate already has an active session");
  var free=db.queryForList("SELECT id,spot_number FROM parking_spots WHERE status='FREE' ORDER BY spot_number LIMIT 1 FOR UPDATE");
  if(free.isEmpty())throw new ResponseStatusException(HttpStatus.CONFLICT,"No free spots available");
  var spot=free.get(0);LocalDateTime now=LocalDateTime.now();String ticketCode="PE-"+now.format(DateTimeFormatter.ofPattern("yyMMdd"))+"-"+UUID.randomUUID().toString().substring(0,8).toUpperCase();
  db.update("INSERT INTO parking_sessions(ticket_code,plate_number,vehicle_type,spot_id,entry_worker_id,entry_time,status,payment_status) VALUES(?,?,?,?,?,?, 'ACTIVE','PENDING')",ticketCode,plate,type,spot.get("id"),workerId,now);
  db.update("UPDATE parking_spots SET status='OCCUPIED' WHERE id=? AND status='FREE'",spot.get("id"));Long id=db.queryForObject("SELECT LAST_INSERT_ID()",Long.class);
  log(workerId,id,"VEHICLE_ENTRY","Ticket "+ticketCode+" issued for "+plate+"; assigned "+spot.get("spot_number"));
  return Map.of("id",id,"ticketCode",ticketCode,"plateNumber",plate,"vehicleType",type,"spotNumber",spot.get("spot_number"),"entryTime",now,"status","ACTIVE","entryWorkerId",workerId,"hourlyRate",rates.get(type));
 }
 @Transactional
 public Map<String,Object> exitByTicket(String ticketCode,long workerId,String paymentMethod){
  requireWorker(workerId);requireActiveShift(workerId);String method=paymentMethod==null?"CASH":paymentMethod.toUpperCase();if(!List.of("CASH","CARD").contains(method))throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Payment method must be CASH or CARD");
  var rows=db.queryForList("SELECT s.id,s.ticket_code AS ticketCode,s.plate_number AS plateNumber,s.vehicle_type AS vehicleType,s.spot_id AS spotId,s.entry_time AS entryTime,s.entry_worker_id AS entryWorkerId,p.spot_number AS spotNumber FROM parking_sessions s JOIN parking_spots p ON p.id=s.spot_id WHERE s.ticket_code=? AND s.status='ACTIVE' FOR UPDATE",ticketCode.trim().toUpperCase());
  if(rows.isEmpty())throw new ResponseStatusException(HttpStatus.NOT_FOUND,"No active parking session found for this ticket");
  var s=rows.get(0);LocalDateTime now=LocalDateTime.now(),start=dt(s.get("entryTime"));BigDecimal amount=fee(start,now,String.valueOf(s.get("vehicleType")));
  db.update("UPDATE parking_sessions SET exit_time=?,fee=?,exit_worker_id=?,payment_method=?,payment_status='PAID',status='COMPLETED' WHERE id=? AND status='ACTIVE'",now,amount,workerId,method,s.get("id"));db.update("UPDATE parking_spots SET status='FREE' WHERE id=?",s.get("spotId"));
  log(workerId,((Number)s.get("id")).longValue(),"VEHICLE_EXIT","Ticket "+ticketCode+" closed; "+method+" payment "+amount);
  return Map.ofEntries(
   Map.entry("id",s.get("id")),
   Map.entry("ticketCode",s.get("ticketCode")),
   Map.entry("plateNumber",s.get("plateNumber")),
   Map.entry("vehicleType",s.get("vehicleType")),
   Map.entry("spotNumber",s.get("spotNumber")),
   Map.entry("entryTime",start),
   Map.entry("exitTime",now),
   Map.entry("fee",amount),
   Map.entry("paymentMethod",method),
   Map.entry("paymentStatus","PAID"),
   Map.entry("status","COMPLETED")
  );
 }
 public Map<String,Object> ticket(String code){var rows=db.queryForList("SELECT s.id,s.ticket_code AS ticketCode,s.plate_number AS plateNumber,s.vehicle_type AS vehicleType,p.spot_number AS spotNumber,s.entry_time AS entryTime,s.exit_time AS exitTime,s.fee,s.payment_status AS paymentStatus,s.status FROM parking_sessions s JOIN parking_spots p ON p.id=s.spot_id WHERE s.ticket_code=?",code.trim().toUpperCase());if(rows.isEmpty())throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Ticket not found");var result=rows.get(0);if("ACTIVE".equals(String.valueOf(result.get("status")))){LocalDateTime start=dt(result.get("entryTime")),now=LocalDateTime.now();result.put("minutesParked",Duration.between(start,now).toMinutes());result.put("accruedFee",fee(start,now,String.valueOf(result.get("vehicleType"))));}return result;}
 @Transactional public Map<String,Object> startShift(long workerId){requireWorker(workerId);Integer n=db.queryForObject("SELECT COUNT(*) FROM worker_shifts WHERE worker_id=? AND status='ACTIVE'",Integer.class,workerId);if(n!=null&&n>0)throw new ResponseStatusException(HttpStatus.CONFLICT,"This worker already has an active shift");LocalDateTime now=LocalDateTime.now();db.update("INSERT INTO worker_shifts(worker_id,start_time,status) VALUES(?,?,'ACTIVE')",workerId,now);Long id=db.queryForObject("SELECT LAST_INSERT_ID()",Long.class);log(workerId,null,"SHIFT_START","Shift started");return Map.of("id",id,"workerId",workerId,"startTime",now,"status","ACTIVE");}
 @Transactional public Map<String,Object> endShift(long workerId){requireWorker(workerId);var rows=db.queryForList("SELECT id,start_time AS startTime FROM worker_shifts WHERE worker_id=? AND status='ACTIVE' ORDER BY start_time DESC LIMIT 1 FOR UPDATE",workerId);if(rows.isEmpty())throw new ResponseStatusException(HttpStatus.CONFLICT,"No active shift found");var shift=rows.get(0);LocalDateTime now=LocalDateTime.now();db.update("UPDATE worker_shifts SET end_time=?,status='COMPLETED' WHERE id=?",now,shift.get("id"));log(workerId,null,"SHIFT_END","Shift ended");long mins=Duration.between(dt(shift.get("startTime")),now).toMinutes();return Map.of("id",shift.get("id"),"startTime",shift.get("startTime"),"endTime",now,"minutesWorked",mins,"status","COMPLETED");}
 public Map<String,Object> workerStatus(long workerId){requireWorker(workerId);var rows=db.queryForList("SELECT id,start_time AS startTime FROM worker_shifts WHERE worker_id=? AND status='ACTIVE' ORDER BY start_time DESC LIMIT 1",workerId);if(rows.isEmpty())return Map.of("active",false);return Map.of("active",true,"shiftId",rows.get(0).get("id"),"startTime",rows.get(0).get("startTime"));}
 public Map<String,Object> reports(LocalDate from,LocalDate to){Timestamp start=Timestamp.valueOf(from.atStartOfDay()),end=Timestamp.valueOf(to.plusDays(1).atStartOfDay());
  Map<String,Object> totals=db.queryForMap("SELECT (SELECT COUNT(*) FROM parking_sessions WHERE entry_time>=? AND entry_time<?) AS entries,(SELECT COUNT(*) FROM parking_sessions WHERE status='COMPLETED' AND exit_time>=? AND exit_time<?) AS completed,(SELECT COALESCE(SUM(fee),0) FROM parking_sessions WHERE status='COMPLETED' AND exit_time>=? AND exit_time<?) AS revenue",start,end,start,end,start,end);
  List<Map<String,Object>> workerRows=db.queryForList("SELECT w.id,w.worker_code AS workerCode,w.full_name AS fullName,COUNT(DISTINCT CASE WHEN s.entry_worker_id=w.id AND s.entry_time>=? AND s.entry_time<? THEN s.id END) AS entries,COUNT(DISTINCT CASE WHEN s.exit_worker_id=w.id AND s.exit_time>=? AND s.exit_time<? THEN s.id END) AS exits,COALESCE(SUM(CASE WHEN s.status='COMPLETED' AND s.exit_worker_id=w.id AND s.exit_time>=? AND s.exit_time<? THEN s.fee ELSE 0 END),0) AS revenue,COALESCE((SELECT SUM(TIMESTAMPDIFF(MINUTE,GREATEST(sh.start_time,?),LEAST(COALESCE(sh.end_time,NOW()),?))) FROM worker_shifts sh WHERE sh.worker_id=w.id AND sh.start_time<? AND COALESCE(sh.end_time,NOW())>?),0) AS minutesWorked FROM workers w LEFT JOIN parking_sessions s ON s.entry_worker_id=w.id OR s.exit_worker_id=w.id GROUP BY w.id,w.worker_code,w.full_name ORDER BY entries DESC",start,end,start,end,start,end,start,end,end,start);
  List<Map<String,Object>> daily=db.queryForList("SELECT d.day,COALESCE(e.entries,0) AS entries,COALESCE(r.revenue,0) AS revenue FROM (SELECT DATE(entry_time) AS day FROM parking_sessions WHERE entry_time>=? AND entry_time<? UNION SELECT DATE(exit_time) AS day FROM parking_sessions WHERE status='COMPLETED' AND exit_time>=? AND exit_time<?) d LEFT JOIN (SELECT DATE(entry_time) AS day,COUNT(*) AS entries FROM parking_sessions WHERE entry_time>=? AND entry_time<? GROUP BY DATE(entry_time)) e ON e.day=d.day LEFT JOIN (SELECT DATE(exit_time) AS day,SUM(fee) AS revenue FROM parking_sessions WHERE status='COMPLETED' AND exit_time>=? AND exit_time<? GROUP BY DATE(exit_time)) r ON r.day=d.day ORDER BY d.day",start,end,start,end,start,end,start,end);
  return Map.of("from",from,"to",to,"totals",totals,"workers",workerRows,"daily",daily);
 }
 public Map<String,Object> workerDashboard(){int total=count("SELECT COUNT(*) FROM parking_spots"),free=count("SELECT COUNT(*) FROM parking_spots WHERE status='FREE'"),parked=count("SELECT COUNT(*) FROM parking_sessions WHERE status='ACTIVE'");return Map.of("totalSpots",total,"freeSpots",free,"occupiedSpots",total-free,"parkedVehicles",parked,"spots",spots(),"activeVehicles",active());}
 public Map<String,Object> dashboard(){int total=count("SELECT COUNT(*) FROM parking_spots"),free=count("SELECT COUNT(*) FROM parking_spots WHERE status='FREE'"),parked=count("SELECT COUNT(*) FROM parking_sessions WHERE status='ACTIVE'");BigDecimal revenue=db.queryForObject("SELECT COALESCE(SUM(fee),0) FROM parking_sessions WHERE status='COMPLETED'",BigDecimal.class);BigDecimal today=db.queryForObject("SELECT COALESCE(SUM(fee),0) FROM parking_sessions WHERE status='COMPLETED' AND DATE(exit_time)=CURRENT_DATE()",BigDecimal.class);return Map.of("totalSpots",total,"freeSpots",free,"occupiedSpots",total-free,"parkedVehicles",parked,"totalRevenue",revenue==null?BigDecimal.ZERO:revenue,"todayRevenue",today==null?BigDecimal.ZERO:today,"spots",spots(),"activeVehicles",active());}
 private int count(String sql){return db.queryForObject(sql,Integer.class);}
 private void requireActiveShift(long id){Integer n=db.queryForObject("SELECT COUNT(*) FROM worker_shifts WHERE worker_id=? AND status='ACTIVE'",Integer.class,id);if(n==null||n==0)throw new ResponseStatusException(HttpStatus.CONFLICT,"Start your shift before processing parking operations");}
 private void requireWorker(long id){Integer n=db.queryForObject("SELECT COUNT(*) FROM workers WHERE id=? AND active=TRUE",Integer.class,id);if(n==null||n==0)throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Worker not found or inactive");}
 private void log(long workerId,Long sessionId,String action,String details){db.update("INSERT INTO activity_logs(worker_id,session_id,action_type,details) VALUES(?,?,?,?)",workerId,sessionId,action,details);}
 private BigDecimal fee(LocalDateTime start,LocalDateTime end,String type){long mins=Math.max(0,Duration.between(start,end).toMinutes());long hours=Math.max(1,(long)Math.ceil(mins/60.0));return rates.get(type).multiply(BigDecimal.valueOf(hours)).setScale(2,RoundingMode.HALF_UP);}
 private LocalDateTime dt(Object o){if(o instanceof LocalDateTime d)return d;if(o instanceof java.sql.Timestamp t)return t.toLocalDateTime();return LocalDateTime.parse(String.valueOf(o).replace(' ','T'));}
}
