package com.parkease;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api")
public class ParkingController {
 private final ParkingService service;
 public ParkingController(ParkingService service){this.service=service;}
 public record EntryRequest(@NotBlank @Pattern(regexp="[A-Za-z0-9 -]{2,20}") String plateNumber,@NotBlank @Pattern(regexp="CAR|MOTORCYCLE|VAN") String vehicleType){}
 public record ExitRequest(@Pattern(regexp="CASH|CARD") String paymentMethod){}
 private AuthService.AuthUser user(HttpServletRequest request){return (AuthService.AuthUser)request.getAttribute("authUser");}
 @GetMapping("/spots") public List<Map<String,Object>> spots(){return service.spots();}
 @GetMapping("/workers") public List<Map<String,Object>> workers(){return service.workers();}
 @GetMapping("/vehicles/active") public List<Map<String,Object>> active(){return service.active();}
 @GetMapping("/history") public List<Map<String,Object>> history(@RequestParam(required=false) String from,@RequestParam(required=false) String to){LocalDate end=to==null?LocalDate.now():LocalDate.parse(to);LocalDate start=from==null?end.minusMonths(6):LocalDate.parse(from);return service.history(start,end);}
 @GetMapping("/vehicles/search") public Map<String,Object> search(@RequestParam String plate){return service.active().stream().filter(v->plate.trim().replaceAll("\\s+"," ").equalsIgnoreCase(String.valueOf(v.get("plateNumber")))).findFirst().orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND,"No active vehicle found for plate "+plate));}
 @GetMapping("/tickets/{code}") public Map<String,Object> ticket(@PathVariable String code){return service.ticket(code);}
 @PostMapping("/vehicles/entry") public Map<String,Object> entry(@Valid @RequestBody EntryRequest r,HttpServletRequest request){return service.entry(r.plateNumber().trim().toUpperCase(),r.vehicleType(),user(request).workerId());}
 @PostMapping("/vehicles/ticket/{code}/exit") public Map<String,Object> exit(@PathVariable String code,@Valid @RequestBody ExitRequest r,HttpServletRequest request){return service.exitByTicket(code,user(request).workerId(),r.paymentMethod());}
 @PostMapping("/workers/{id}/shift/start") public Map<String,Object> startShift(@PathVariable long id){return service.startShift(id);}
 @PostMapping("/workers/{id}/shift/end") public Map<String,Object> endShift(@PathVariable long id){return service.endShift(id);}
 @GetMapping("/workers/{id}/shift") public Map<String,Object> shift(@PathVariable long id){return service.workerStatus(id);}
 @GetMapping("/admin/reports") public Map<String,Object> reports(@RequestParam String from,@RequestParam String to){LocalDate start=LocalDate.parse(from),end=LocalDate.parse(to);if(end.isBefore(start))throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"End date must be on or after start date");return service.reports(start,end);}
 @GetMapping("/dashboard") public Map<String,Object> dashboard(){return service.dashboard();}
 @GetMapping("/worker/dashboard") public Map<String,Object> workerDashboard(){return service.workerDashboard();}
}
